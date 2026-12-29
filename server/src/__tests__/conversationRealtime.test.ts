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
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import ReadLog from "../models/ReadLog";
import ConversationPreference from "../models/ConversationPreference";
import roomRoutes from "../routes/rooms";
import { errorHandler } from "../middleware/errorHandler";
import socketHandler from "../socket/socketHandler";
import { socketAuth } from "../middleware/socketAuth";
import { signAccessToken } from "../services/token";
import { resetRateLimitsForTests } from "../socket/rateLimit";
import { setSocketIO } from "../config/io";
import { getUserSocketIds } from "../socket/onlineUsers";
import { generatePublicId } from "../utils/publicId";
import {
    triggerMentionNotifications,
    triggerPushForRoom,
} from "../socket/shared";
import { sendFriendRequest } from "../services/friendship";
import { sendLocalizedPush } from "../services/pushNotification";
import { emitSystemMessage } from "../services/systemMessages";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type {
    ConversationMessageEvent,
    ConversationStatePayload,
    MessageAck,
    PushNotificationPayload,
} from "../../../shared/types";
import type { LanguageCode } from "../../../shared/i18n";

vi.mock("../services/pushNotification", () => ({
    sendLocalizedPush: vi.fn().mockResolvedValue(undefined),
}));

let app: express.Express;
let httpServer: ReturnType<typeof createServer>;
let ioServer: SocketIOServer;
let port: number;
let counter = 0;
const openClients: ClientSocket[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function socketIdOf(client: ClientSocket): string {
    if (!client.id) throw new Error("socket id missing");
    return client.id;
}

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

function createApp(): express.Express {
    const instance = express();
    instance.use(express.json());
    instance.use("/api/rooms", roomRoutes);
    instance.use(errorHandler);
    return instance;
}

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, "-")}-${counter}-rt@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function userIdOf(user: { _id: unknown }): string {
    return String(user._id);
}

function auth(
    req: request.Test,
    user: { _id: unknown },
): request.Test {
    const token = signAccessToken(
        userIdOf(user),
        String(new mongoose.Types.ObjectId()),
    );
    return req.set("Authorization", `Bearer ${token}`);
}

async function connectClient(userId: string): Promise<ClientSocket> {
    const token = signAccessToken(
        userId,
        String(new mongoose.Types.ObjectId()),
    );
    const client = ioc(`http://localhost:${port}`, {
        transports: ["websocket"],
        auth: { token },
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
        () => Boolean(getUserSocketIds(userId)?.has(socketIdOf(client))),
        3000,
        "socket not registered",
    );
    await sleep(250);
    return client;
}

async function joinRoom(
    client: ClientSocket,
    roomId: string,
): Promise<void> {
    client.emit("join", roomId);
    await waitUntil(
        () =>
            Boolean(
                ioServer.sockets.adapter.rooms
                    .get(roomId)
                    ?.has(socketIdOf(client)),
            ),
        3000,
        "socket did not join room",
    );
}

function collect<T = unknown>(
    client: ClientSocket,
    event: string,
): T[] {
    const events: T[] = [];
    client.on(event, (payload: T) => events.push(payload));
    return events;
}

function emitAck(
    client: ClientSocket,
    event: string,
    payload: unknown,
): Promise<MessageAck> {
    return new Promise((resolve) => {
        client.emit(event, payload, (res: MessageAck) =>
            resolve(res ?? {}),
        );
    });
}

async function lastReadAtFor(
    roomId: string,
    userId: string,
): Promise<Date | undefined> {
    const room = await Room.findById(roomId).lean<{
        lastReadAt?: Map<string, Date> | Record<string, Date>;
    }>();
    const value = room?.lastReadAt;
    if (!value) return undefined;
    if (value instanceof Map) return value.get(userId);
    return (value as Record<string, Date>)[userId];
}

beforeAll(async () => {
    await startTestDb();
    app = createApp();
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
});

beforeEach(async () => {
    await clearTestDb();
    resetRateLimitsForTests();
    counter = 0;
    vi.mocked(sendLocalizedPush).mockReset();
    vi.mocked(sendLocalizedPush).mockResolvedValue(undefined);
});

afterEach(() => {
    for (const client of openClients.splice(0)) {
        client.close();
    }
    vi.restoreAllMocks();
});

describe("conversation:updated targeting", () => {
    it("envia estado completo apenas para as sessões do usuário afetado", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "group",
            name: "Prefs",
            participants: [alice._id, bob._id],
        });
        const roomId = String(room._id);

        const aliceTab1 = await connectClient(aliceId);
        const aliceTab2 = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);

        const aliceTab1Events = collect<ConversationStatePayload>(
            aliceTab1,
            "conversation:updated",
        );
        const aliceTab2Events = collect<ConversationStatePayload>(
            aliceTab2,
            "conversation:updated",
        );
        const bobEvents = collect<ConversationStatePayload>(
            bobClient,
            "conversation:updated",
        );

        const patch = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            alice,
        ).send({ pinned: true, muted: true });
        expect(patch.status).toBe(200);
        expect(patch.body).toEqual({
            roomId,
            preferences: {
                pinned: true,
                muted: true,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 1,
        });

        await waitUntil(
            () =>
                aliceTab1Events.length === 1 &&
                aliceTab2Events.length === 1,
        );
        expect(aliceTab1Events[0]).toEqual(patch.body);
        expect(aliceTab2Events[0]).toEqual(patch.body);
        await sleep(150);
        expect(bobEvents).toHaveLength(0);

        const unread = await auth(
            request(app).post(`/api/rooms/${roomId}/unread`),
            alice,
        ).send({});
        expect(unread.status).toBe(200);
        expect(unread.body.revision).toBe(2);
        expect(unread.body.preferences.markedUnread).toBe(true);

        await waitUntil(
            () =>
                aliceTab1Events.length === 2 &&
                aliceTab2Events.length === 2,
        );
        expect(aliceTab1Events[1]).toEqual(unread.body);
        expect(aliceTab2Events[1]).toEqual(unread.body);

        const read = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            alice,
        ).send({});
        expect(read.status).toBe(200);
        expect(read.body.revision).toBe(3);
        expect(read.body.preferences.markedUnread).toBe(false);

        await waitUntil(
            () =>
                aliceTab1Events.length === 3 &&
                aliceTab2Events.length === 3,
        );
        expect(aliceTab1Events[2]).toEqual(read.body);
        expect(aliceTab2Events[2]).toEqual(read.body);
        await sleep(150);
        expect(bobEvents).toHaveLength(0);

        const bobPatch = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            bob,
        ).send({ archived: true });
        expect(bobPatch.status).toBe(200);
        expect(bobPatch.body.revision).toBe(1);

        await waitUntil(() => bobEvents.length === 1);
        expect(bobEvents[0]).toEqual(bobPatch.body);
        await sleep(150);
        expect(aliceTab1Events).toHaveLength(3);
        expect(aliceTab2Events).toHaveLength(3);

        const aliceList = await auth(
            request(app).get("/api/rooms"),
            alice,
        );
        const aliceRoom = aliceList.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(aliceRoom.preferences).toEqual({
            pinned: true,
            muted: true,
            archived: false,
            markedUnread: false,
        });
        expect(aliceRoom.revision).toBe(3);
    });
});

describe("conversation:message hints", () => {
    it("entrega hints para participantes, outras abas e preserva message da sala", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const carol = await createUser("Carol");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "group",
            name: "Hints",
            participants: [alice._id, bob._id],
        });
        const roomId = String(room._id);

        const aliceJoined = await connectClient(aliceId);
        const aliceOtherTab = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        const carolClient = await connectClient(userIdOf(carol));
        await joinRoom(aliceJoined, roomId);

        const aliceJoinedMessages = collect<{
            _id: string;
            content: string;
            room: string;
        }>(aliceJoined, "message");
        const aliceJoinedReplies = collect(aliceJoined, "thread_reply");
        const aliceOtherMessages = collect(aliceOtherTab, "message");
        const bobMessages = collect(bobClient, "message");
        const carolMessages = collect(carolClient, "message");
        const aliceJoinedHints = collect<ConversationMessageEvent>(
            aliceJoined,
            "conversation:message",
        );
        const aliceOtherHints = collect<ConversationMessageEvent>(
            aliceOtherTab,
            "conversation:message",
        );
        const bobHints = collect<ConversationMessageEvent>(
            bobClient,
            "conversation:message",
        );
        const carolHints = collect<ConversationMessageEvent>(
            carolClient,
            "conversation:message",
        );

        const content = `@Bob ${"x".repeat(150)}`;
        const ack = await emitAck(aliceJoined, "message", {
            roomId,
            content,
            attachments: [],
            clientMessageId: "client-msg-1",
        });
        expect(ack.error).toBeUndefined();

        await waitUntil(
            () =>
                aliceJoinedHints.length === 1 &&
                aliceOtherHints.length === 1 &&
                bobHints.length === 1,
        );
        await sleep(150);

        expect(carolHints).toHaveLength(0);
        expect(carolMessages).toHaveLength(0);
        expect(aliceOtherMessages).toHaveLength(0);
        expect(bobMessages).toHaveLength(0);
        expect(aliceJoinedMessages).toHaveLength(1);

        const stored = await Message.findOne({
            room: room._id,
            sender: alice._id,
        }).lean();
        expect(stored).not.toBeNull();
        const hint = bobHints[0];
        expect(hint).toEqual({
            roomId,
            messageId: String(stored!._id),
            sender: {
                _id: aliceId,
                name: "Alice",
                avatar: "",
            },
            preview: `${content.slice(0, 97)}...`,
            createdAt: stored!.createdAt.toISOString(),
            mentionedUserIds: [bobId],
        });
        expect(hint.preview).toHaveLength(100);
        expect(aliceJoinedHints[0]).toEqual(hint);
        expect(aliceOtherHints[0]).toEqual(hint);
        expect(aliceJoinedMessages[0]._id).toBe(hint.messageId);
        expect(aliceJoinedMessages[0].room).toBe(roomId);

        const duplicateAck = await emitAck(aliceJoined, "message", {
            roomId,
            content,
            attachments: [],
            clientMessageId: "client-msg-1",
        });
        expect(duplicateAck.error).toBeUndefined();
        await sleep(200);
        expect(bobHints).toHaveLength(1);
        expect(
            await Message.countDocuments({
                room: room._id,
                sender: alice._id,
            }),
        ).toBe(1);

        const replyContent = "resposta curta @Bob";
        const replyAck = await emitAck(aliceJoined, "reply", {
            roomId,
            parentId: hint.messageId,
            content: replyContent,
            attachments: [],
        });
        expect(replyAck.error).toBeUndefined();

        await waitUntil(
            () =>
                bobHints.length === 2 &&
                aliceOtherHints.length === 2 &&
                aliceJoinedHints.length === 2 &&
                aliceJoinedMessages.length === 2 &&
                aliceJoinedReplies.length === 1,
        );
        expect(bobHints[1]).toMatchObject({
            roomId,
            preview: replyContent,
            sender: {
                _id: aliceId,
                name: "Alice",
                avatar: "",
            },
            mentionedUserIds: [bobId],
        });
        expect(bobHints[1].messageId).not.toBe(hint.messageId);
        expect(carolHints).toHaveLength(0);
        expect(bobMessages).toHaveLength(0);

        const hintsBeforeSystem = bobHints.length;
        await emitSystemMessage(roomId, "system event");
        await sleep(200);
        expect(bobHints).toHaveLength(hintsBeforeSystem);
    });
});

describe("read_messages consistency", () => {
    it("persiste recibos, limpa marcador e emite eventos; falha parcial não emite sucesso", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "group",
            name: "Read",
            participants: [alice._id, bob._id],
        });
        const roomId = String(room._id);

        const message = await Message.create({
            sender: bob._id,
            room: room._id,
            content: "primeira",
            mentions: [alice._id],
        });
        const markUnread = await auth(
            request(app).post(`/api/rooms/${roomId}/unread`),
            alice,
        ).send({});
        expect(markUnread.body.revision).toBe(1);

        const aliceJoined = await connectClient(aliceId);
        const aliceSecond = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        await joinRoom(aliceJoined, roomId);
        await joinRoom(bobClient, roomId);

        const aliceMessagesRead = collect<{
            messageIds: string[];
            userId: string;
        }>(aliceJoined, "messages_read");
        const bobMessagesRead = collect<{
            messageIds: string[];
            userId: string;
        }>(bobClient, "messages_read");
        const aliceUpdatedJoined = collect<ConversationStatePayload>(
            aliceJoined,
            "conversation:updated",
        );
        const aliceUpdatedSecond = collect<ConversationStatePayload>(
            aliceSecond,
            "conversation:updated",
        );
        const bobUpdated = collect<ConversationStatePayload>(
            bobClient,
            "conversation:updated",
        );

        aliceJoined.emit("read_messages", {
            roomId,
            messageIds: [String(message._id)],
        });

        await waitUntil(
            () =>
                aliceMessagesRead.length === 1 &&
                bobMessagesRead.length === 1 &&
                aliceUpdatedJoined.length === 1 &&
                aliceUpdatedSecond.length === 1,
        );
        expect(aliceMessagesRead[0]).toEqual({
            messageIds: [String(message._id)],
            userId: aliceId,
        });
        expect(bobMessagesRead[0]).toEqual(aliceMessagesRead[0]);
        expect(aliceUpdatedJoined[0]).toEqual({
            roomId,
            preferences: {
                pinned: false,
                muted: false,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 2,
        });
        expect(aliceUpdatedSecond[0]).toEqual(aliceUpdatedJoined[0]);
        await sleep(150);
        expect(bobUpdated).toHaveLength(0);

        const storedMessage = await Message.findById(message._id).lean();
        expect(
            (storedMessage?.readBy ?? []).map((id) => String(id)),
        ).toEqual([aliceId]);
        expect(
            await ReadLog.countDocuments({
                userId: alice._id,
                roomId: room._id,
                messageId: message._id,
            }),
        ).toBe(1);
        const prefAfterRead = await ConversationPreference.findOne({
            userId: alice._id,
            roomId: room._id,
        }).lean();
        expect(prefAfterRead?.markedUnreadAt).toBeNull();
        expect(prefAfterRead?.revision).toBe(2);
        const cursorAfterFirstRead = await lastReadAtFor(roomId, aliceId);
        expect(cursorAfterFirstRead).toBeInstanceOf(Date);

        await sleep(10);
        const secondMessage = await Message.create({
            sender: bob._id,
            room: room._id,
            content: "segunda",
            mentions: [alice._id],
        });
        const markUnreadAgain = await auth(
            request(app).post(`/api/rooms/${roomId}/unread`),
            alice,
        ).send({});
        expect(markUnreadAgain.body.revision).toBe(3);
        await waitUntil(
            () =>
                aliceUpdatedJoined.length === 2 &&
                aliceUpdatedSecond.length === 2,
        );
        aliceMessagesRead.length = 0;
        bobMessagesRead.length = 0;
        aliceUpdatedJoined.length = 0;
        aliceUpdatedSecond.length = 0;
        bobUpdated.length = 0;

        const prefSpy = vi
            .spyOn(ConversationPreference, "findOneAndUpdate")
            .mockRejectedValueOnce(new Error("preference failure"));
        aliceJoined.emit("read_messages", {
            roomId,
            messageIds: [String(secondMessage._id)],
        });
        await waitUntil(async () => {
            const doc = await Message.findById(secondMessage._id).lean();
            const cursor = await lastReadAtFor(roomId, aliceId);
            return (
                (doc?.readBy ?? []).some(
                    (id) => String(id) === aliceId,
                ) &&
                cursor !== undefined &&
                cursor.getTime() > cursorAfterFirstRead!.getTime()
            );
        });

        prefSpy.mockRestore();
        await sleep(200);
        expect(aliceMessagesRead).toHaveLength(0);
        expect(bobMessagesRead).toHaveLength(0);
        expect(aliceUpdatedJoined).toHaveLength(0);
        expect(aliceUpdatedSecond).toHaveLength(0);
        expect(bobUpdated).toHaveLength(0);
        const prefAfterFailure = await ConversationPreference.findOne({
            userId: alice._id,
            roomId: room._id,
        }).lean();
        expect(prefAfterFailure?.revision).toBe(3);
        expect(prefAfterFailure?.markedUnreadAt).toBeInstanceOf(Date);
        expect(
            await ReadLog.countDocuments({
                userId: alice._id,
                roomId: room._id,
                messageId: secondMessage._id,
            }),
        ).toBe(1);

        aliceJoined.emit("read_messages", {
            roomId,
            messageIds: [String(secondMessage._id)],
        });
        await waitUntil(
            () =>
                aliceMessagesRead.length === 1 &&
                bobMessagesRead.length === 1 &&
                aliceUpdatedJoined.length === 1 &&
                aliceUpdatedSecond.length === 1,
        );
        expect(aliceMessagesRead[0].messageIds).toEqual([
            String(secondMessage._id),
        ]);
        expect(aliceUpdatedJoined[0].revision).toBe(4);
        expect(aliceUpdatedJoined[0].preferences.markedUnread).toBe(false);
        expect(aliceUpdatedSecond[0]).toEqual(aliceUpdatedJoined[0]);
        const prefAfterRetry = await ConversationPreference.findOne({
            userId: alice._id,
            roomId: room._id,
        }).lean();
        expect(prefAfterRetry?.revision).toBe(4);
        expect(prefAfterRetry?.markedUnreadAt).toBeNull();
        expect(
            await ReadLog.countDocuments({
                userId: alice._id,
                roomId: room._id,
                messageId: secondMessage._id,
            }),
        ).toBe(1);
        const cursorAfterRetry = await lastReadAtFor(roomId, aliceId);
        expect(cursorAfterRetry).toBeInstanceOf(Date);
        expect(cursorAfterRetry!.getTime()).toBeGreaterThanOrEqual(
            cursorAfterFirstRead!.getTime(),
        );
    });

    it("ignora IDs de mensagens de outra sala e não avança cursor", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const room = await Room.create({
            type: "group",
            name: "Read Room",
            participants: [alice._id, bob._id],
        });
        const otherRoom = await Room.create({
            type: "group",
            name: "Other Room",
            participants: [alice._id, bob._id],
        });
        const otherMessage = await Message.create({
            sender: bob._id,
            room: otherRoom._id,
            content: "outra sala",
        });
        const aliceClient = await connectClient(userIdOf(alice));
        await joinRoom(aliceClient, String(room._id));
        const messagesRead = collect(aliceClient, "messages_read");
        const updated = collect(aliceClient, "conversation:updated");

        aliceClient.emit("read_messages", {
            roomId: String(room._id),
            messageIds: [String(otherMessage._id)],
        });
        await sleep(250);

        expect(messagesRead).toHaveLength(0);
        expect(updated).toHaveLength(0);
        expect(
            await Message.countDocuments({
                _id: otherMessage._id,
                readBy: alice._id,
            }),
        ).toBe(0);
        expect(await ReadLog.countDocuments()).toBe(0);
        expect(
            await lastReadAtFor(String(room._id), userIdOf(alice)),
        ).toBeUndefined();
        expect(
            await ConversationPreference.countDocuments({
                userId: alice._id,
                roomId: room._id,
            }),
        ).toBe(0);
    });
});

describe("push mute filtering", () => {
    it("filtra push de mensagem e menção para sala mutada, preservando unread e mention:new", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const carol = await createUser("Carol");
        const dave = await createUser("Dave");
        const room = await Room.create({
            type: "group",
            name: "Muted Room",
            participants: [alice._id, bob._id, carol._id],
        });
        const roomId = String(room._id);
        await ConversationPreference.create({
            userId: bob._id,
            roomId: room._id,
            mutedAt: new Date(),
        });

        const messageId = new mongoose.Types.ObjectId();
        await triggerPushForRoom(
            roomId,
            userIdOf(alice),
            "Alice",
            "hello push",
            String(messageId),
        );
        expect(sendLocalizedPush).toHaveBeenCalledTimes(1);
        const roomPushCall = vi.mocked(sendLocalizedPush).mock.calls[0];
        expect(
            (roomPushCall[0] as Array<string | mongoose.Types.ObjectId>).map(
                String,
            ),
        ).toEqual([userIdOf(carol)]);
        const roomBuilder = roomPushCall[1] as (
            language: LanguageCode,
        ) => PushNotificationPayload;
        expect(roomBuilder("en")).toMatchObject({
            body: "hello push",
            tag: roomId,
            data: {
                roomId,
                messageId: String(messageId),
                senderId: userIdOf(alice),
            },
        });

        const bobClient = await connectClient(userIdOf(bob));
        const carolClient = await connectClient(userIdOf(carol));
        const aliceClient = await connectClient(userIdOf(alice));
        await joinRoom(aliceClient, roomId);
        const bobMentions = collect(bobClient, "mention:new");
        const carolMentions = collect(carolClient, "mention:new");
        const bobHints = collect<ConversationMessageEvent>(
            bobClient,
            "conversation:message",
        );
        vi.mocked(sendLocalizedPush).mockClear();
        await triggerMentionNotifications(
            ioServer,
            roomId,
            userIdOf(alice),
            { name: "Alice", avatar: "" },
            {
                _id: new mongoose.Types.ObjectId(),
                content: "@Bob @Carol hello",
                createdAt: new Date(),
            },
            [userIdOf(bob), userIdOf(carol)],
        );
        expect(sendLocalizedPush).toHaveBeenCalledTimes(1);
        const mentionPushCall = vi.mocked(sendLocalizedPush).mock.calls[0];
        expect(
            (
                mentionPushCall[0] as Array<
                    string | mongoose.Types.ObjectId
                >
            ).map(String),
        ).toEqual([userIdOf(carol)]);
        expect(bobMentions).toHaveLength(1);
        expect(carolMentions).toHaveLength(1);

        const ack = await emitAck(aliceClient, "message", {
            roomId,
            content: "@Bob mensagem",
            attachments: [],
        });
        expect(ack.error).toBeUndefined();
        await waitUntil(() => bobHints.length === 1);
        expect(bobHints[0]).toMatchObject({
            roomId,
            preview: "@Bob mensagem",
            mentionedUserIds: [userIdOf(bob)],
        });
        const list = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        const mutedRoom = list.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(mutedRoom.unreadCount).toBe(1);
        expect(mutedRoom.mentionUnreadCount).toBe(1);
        expect(mutedRoom.preferences.muted).toBe(true);

        const directRoom = await Room.create({
            type: "direct",
            participants: [alice._id, dave._id],
        });
        await ConversationPreference.create({
            userId: dave._id,
            roomId: directRoom._id,
            mutedAt: new Date(),
        });
        vi.mocked(sendLocalizedPush).mockClear();
        await sendFriendRequest(userIdOf(alice), userIdOf(dave));
        expect(sendLocalizedPush).toHaveBeenCalledTimes(1);
        const friendPushCall = vi.mocked(sendLocalizedPush).mock.calls[0];
        expect(
            (
                friendPushCall[0] as Array<
                    string | mongoose.Types.ObjectId
                >
            ).map(String),
        ).toEqual([userIdOf(dave)]);
        const friendBuilder = friendPushCall[1] as (
            language: LanguageCode,
        ) => PushNotificationPayload;
        expect(friendBuilder("en").data?.url).toBe("/friends");
    });
});
