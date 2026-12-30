import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import mongoose from "mongoose";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, type Socket as ClientSocket } from "socket.io-client";
import type { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import Activity from "../models/Activity";
import socketHandler from "../socket/socketHandler";
import { socketAuth } from "../middleware/socketAuth";
import { signAccessToken } from "../services/token";
import { resetRateLimitsForTests } from "../socket/rateLimit";
import { setSocketIO } from "../config/io";
import { getUserSocketIds } from "../socket/onlineUsers";
import { generatePublicId } from "../utils/publicId";
import { recordMessageActivities } from "../services/activity";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type { ActivityItemPayload, MessageAck } from "../../../shared/types";

vi.mock("../services/pushNotification", () => ({
    sendLocalizedPush: vi.fn().mockResolvedValue(undefined),
}));

let httpServer: ReturnType<typeof createServer>;
let ioServer: SocketIOServer;
let port: number;
let counter = 0;
const openClients: ClientSocket[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(
    check: () => boolean | Promise<boolean>,
    timeoutMs = 4000,
    message = "condition not met",
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await check()) return;
        await sleep(25);
    }
    throw new Error(message);
}

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase()}-${counter}-mh@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function tokenOf(userId: string) {
    return signAccessToken(userId, String(new mongoose.Types.ObjectId()));
}

async function connectClient(userId: string): Promise<ClientSocket> {
    const client = ioc(`http://localhost:${port}`, {
        transports: ["websocket"],
        auth: { token: tokenOf(userId) },
        reconnection: false,
    });
    openClients.push(client);
    await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
            () => reject(new Error("socket connect timeout")),
            3000,
        );
        client.once("connect", () => {
            clearTimeout(timer);
            resolve();
        });
        client.once("connect_error", (error) => {
            clearTimeout(timer);
            reject(error);
        });
    });
    await waitUntil(
        () => Boolean(getUserSocketIds(userId)?.has(client.id!)),
        3000,
        "socket not registered",
    );
    return client;
}

function collect<T>(client: ClientSocket, event: string): T[] {
    const events: T[] = [];
    client.on(event, (payload: T) => events.push(payload));
    return events;
}

async function joinRoom(client: ClientSocket, roomId: string): Promise<void> {
    client.emit("join", roomId);
    await waitUntil(
        () =>
            Boolean(
                ioServer.sockets.adapter.rooms
                    .get(roomId)
                    ?.has(client.id!),
            ),
        3000,
        "socket did not join room",
    );
}

function emitAck(
    client: ClientSocket,
    event: string,
    payload: unknown,
): Promise<MessageAck> {
    return new Promise((resolve) => {
        client.emit(event, payload, (res: MessageAck) => resolve(res ?? {}));
    });
}

beforeAll(async () => {
    await startTestDb();
    httpServer = createServer();
    ioServer = new SocketIOServer(httpServer, {
        transports: ["websocket"],
    });
    setSocketIO(ioServer);
    ioServer.use(socketAuth);
    socketHandler(ioServer);
    await new Promise<void>((resolve) => {
        httpServer.listen(0, resolve);
    });
    port = (httpServer.address() as AddressInfo).port;
});

afterAll(async () => {
    ioServer.close();
    httpServer.close();
    setSocketIO(null as unknown as SocketIOServer);
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
    resetRateLimitsForTests();
    counter = 0;
});

afterEach(() => {
    for (const client of openClients.splice(0)) {
        client.close();
    }
    vi.restoreAllMocks();
});

describe("message hook Activity integration", () => {
    it("creates mention Activity only for eligible group recipients and preserves events", async () => {
        const sender = await createUser("Sender");
        const mentioned = await createUser("Mentioned");
        const blockedSender = await createUser("Blocker");
        blockedSender.blockedUsers = [sender._id];
        await blockedSender.save();
        const bystander = await createUser("Bystander");
        const room = await Room.create({
            type: "group",
            name: "Hooks",
            participants: [
                sender._id,
                mentioned._id,
                blockedSender._id,
                bystander._id,
            ],
        });

        const senderClient = await connectClient(String(sender._id));
        const mentionedClient = await connectClient(String(mentioned._id));
        const blockerClient = await connectClient(String(blockedSender._id));
        await joinRoom(senderClient, String(room._id));
        await sleep(100);
        const senderMessages = collect(senderClient, "message");
        const mentionedActivity = collect<ActivityItemPayload>(
            mentionedClient,
            "activity:new",
        );
        const mentionedEvents = collect(mentionedClient, "mention:new");
        const blockerActivity = collect<ActivityItemPayload>(
            blockerClient,
            "activity:new",
        );

        const ack = await emitAck(senderClient, "message", {
            roomId: String(room._id),
            content: "hi @Mentioned and @Blocker",
            clientMessageId: "msg-mention-1",
        });
        expect(ack).toEqual({});
        await sleep(200);

        expect(senderMessages).toHaveLength(1);
        expect(mentionedEvents).toHaveLength(1);
        expect(mentionedEvents[0]).toMatchObject({
            roomId: String(room._id),
        });

        const message = await Message.findOne({
            room: room._id,
            clientMessageId: "msg-mention-1",
        }).lean();
        expect(message).not.toBeNull();

        const rows = await Activity.find({ room: room._id }).lean();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            recipient: mentionRecipientId(mentioned._id),
            actor: sender._id,
            type: "mention",
            message: message!._id,
            dedupeKey: `mention:${message!._id}`,
            readAt: null,
        });
        expect(rows[0]).not.toHaveProperty("content");
        expect(JSON.stringify(rows[0])).not.toContain("hi @Mentioned");

        await waitUntil(() => mentionedActivity.length === 1);
        expect(mentionedActivity[0]).toMatchObject({
            type: "mention",
            target: {
                kind: "message",
                messageId: String(message!._id),
                roomId: String(room._id),
            },
        });
        expect(mentionedActivity[0].preview).toBe("hi @Mentioned and @Blocker");
        expect(blockerActivity).toHaveLength(0);
    });

    it("creates no mention Activity in direct rooms", async () => {
        const sender = await createUser("DirectSender");
        const target = await createUser("DirectTarget");
        const room = await Room.create({
            type: "direct",
            participants: [sender._id, target._id],
        });
        const senderClient = await connectClient(String(sender._id));
        const targetClient = await connectClient(String(target._id));
        const targetActivity = collect(targetClient, "activity:new");
        await sleep(100);

        const ack = await emitAck(senderClient, "message", {
            roomId: String(room._id),
            content: "hello @DirectTarget",
            clientMessageId: "msg-direct-1",
        });
        expect(ack).toEqual({});
        await sleep(200);
        expect(await Activity.countDocuments()).toBe(0);
        expect(targetActivity).toHaveLength(0);
    });

    it("creates reply Activity for the parent author with precedence rules", async () => {
        const sender = await createUser("ReplySender");
        const author = await createUser("ReplyAuthor");
        const other = await createUser("ReplyOther");
        const room = await Room.create({
            type: "group",
            name: "Replies",
            participants: [sender._id, author._id, other._id],
        });

        const senderClient = await connectClient(String(sender._id));
        const authorClient = await connectClient(String(author._id));
        const authorActivity = collect<ActivityItemPayload>(
            authorClient,
            "activity:new",
        );
        await sleep(100);

        const parent = await Message.create({
            sender: author._id,
            room: room._id,
            content: "parent",
        });
        // Self reply creates no Activity.
        const selfParent = await Message.create({
            sender: sender._id,
            room: room._id,
            content: "self parent",
        });

        const selfAck = await emitAck(senderClient, "reply", {
            roomId: String(room._id),
            parentId: String(selfParent._id),
            content: "self reply",
            clientMessageId: "reply-self-1",
        });
        expect(selfAck).toEqual({});
        await sleep(150);
        expect(await Activity.countDocuments()).toBe(0);

        const replyAck = await emitAck(senderClient, "reply", {
            roomId: String(room._id),
            parentId: String(parent._id),
            content: "reply body",
            clientMessageId: "reply-1",
        });
        expect(replyAck).toEqual({});
        await sleep(200);

        const replyMessage = await Message.findOne({
            room: room._id,
            clientMessageId: "reply-1",
        }).lean();
        const replyRows = await Activity.find({ type: "reply" }).lean();
        expect(replyRows).toHaveLength(1);
        expect(replyRows[0]).toMatchObject({
            recipient: mentionRecipientId(author._id),
            actor: sender._id,
            type: "reply",
            room: room._id,
            message: replyMessage!._id,
            dedupeKey: `reply:${replyMessage!._id}`,
        });
        await waitUntil(() => authorActivity.length >= 1);
        expect(authorActivity[0].type).toBe("reply");

        // Mention wins over reply for the mentioned parent author.
        const mentionedAck = await emitAck(senderClient, "reply", {
            roomId: String(room._id),
            parentId: String(parent._id),
            content: "hey @ReplyAuthor",
            clientMessageId: "reply-mentioned-1",
        });
        expect(mentionedAck).toEqual({});
        await sleep(200);
        const mentionedMessage = await Message.findOne({
            room: room._id,
            clientMessageId: "reply-mentioned-1",
        }).lean();
        const authorRows = await Activity.find({
            recipient: author._id,
            type: "mention",
        }).lean();
        expect(authorRows).toHaveLength(1);
        expect(authorRows[0].dedupeKey).toBe(
            `mention:${mentionedMessage!._id}`,
        );
        expect(
            await Activity.countDocuments({
                message: mentionedMessage!._id,
                type: "reply",
            }),
        ).toBe(0);
    });

    it("skips reply Activity when the parent author is blocked", async () => {
        const sender = await createUser("BlockReplySender");
        const author = await createUser("BlockReplyAuthor");
        sender.blockedUsers = [author._id];
        await sender.save();
        const room = await Room.create({
            type: "group",
            name: "BlockedReply",
            participants: [sender._id, author._id],
        });
        const parent = await Message.create({
            sender: author._id,
            room: room._id,
            content: "parent",
        });
        await recordMessageActivities({
            io: ioServer,
            actorId: String(sender._id),
            roomId: String(room._id),
            messageId: String(parent._id),
            mentions: [],
            parentAuthorId: String(author._id),
        });
        expect(await Activity.countDocuments()).toBe(0);
    });

    it("dedupes duplicate hook invocation without a second event", async () => {
        const sender = await createUser("DupSender");
        const mentioned = await createUser("DupMentioned");
        const room = await Room.create({
            type: "group",
            name: "DupHook",
            participants: [sender._id, mentioned._id],
        });
        const mentionedClient = await connectClient(String(mentioned._id));
        const activityEvents = collect(mentionedClient, "activity:new");
        await sleep(100);
        const message = await Message.create({
            sender: sender._id,
            room: room._id,
            content: "hi @DupMentioned",
            mentions: [mentioned._id],
        });

        const input = {
            io: ioServer,
            actorId: String(sender._id),
            roomId: String(room._id),
            messageId: String(message._id),
            mentions: [String(mentioned._id)],
        };
        await recordMessageActivities(input);
        await recordMessageActivities(input);
        await sleep(150);
        expect(await Activity.countDocuments()).toBe(1);
        expect(activityEvents).toHaveLength(1);
    });

    it("isolates Activity failure from persistence, delivery, mention events and ack", async () => {
        const sender = await createUser("FailSender");
        const mentioned = await createUser("FailMentioned");
        const room = await Room.create({
            type: "group",
            name: "FailHook",
            participants: [sender._id, mentioned._id],
        });
        const senderClient = await connectClient(String(sender._id));
        const mentionedClient = await connectClient(String(mentioned._id));
        await joinRoom(senderClient, String(room._id));
        await sleep(100);
        const senderMessages = collect(senderClient, "message");
        const mentionEvents = collect(mentionedClient, "mention:new");
        const activityEvents = collect(mentionedClient, "activity:new");
        const createSpy = vi.spyOn(Activity, "create").mockRejectedValue(
            Object.assign(new Error("SECRET_WRITE_FAILURE"), {
                name: "MongoServerError",
                code: 121,
            }),
        );

        const ack = await emitAck(senderClient, "message", {
            roomId: String(room._id),
            content: "still delivered @FailMentioned",
            clientMessageId: "fail-msg-1",
        });
        expect(ack).toEqual({});
        await sleep(250);
        expect(createSpy).toHaveBeenCalled();
        expect(await Activity.countDocuments()).toBe(0);
        expect(senderMessages).toHaveLength(1);
        expect(mentionEvents).toHaveLength(1);
        expect(activityEvents).toHaveLength(0);
        expect(
            await Message.countDocuments({
                room: room._id,
                clientMessageId: "fail-msg-1",
            }),
        ).toBe(1);
    });
});

function mentionRecipientId(id: mongoose.Types.ObjectId) {
    return id;
}
