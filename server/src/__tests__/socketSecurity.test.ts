import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
} from "vitest";
import { createServer } from "http";
import mongoose from "mongoose";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import socketHandler from "../socket/socketHandler";
import { socketAuth } from "../middleware/socketAuth";
import { signAccessToken } from "../services/token";
import { generatePublicId } from "../utils/publicId";
import { resetRateLimitsForTests } from "../socket/rateLimit";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

let httpServer: ReturnType<typeof createServer>;
let ioServer: SocketIOServer;
let port: number;
let counter = 0;
const openClients: ClientSocket[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, "-")}-${counter}-s@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function connectClient(userId: string): Promise<ClientSocket> {
    return new Promise((resolve) => {
        const token = signAccessToken(userId, "session-test");
        const client = ioc(`http://localhost:${port}`, {
            transports: ["websocket"],
            auth: { token },
        });
        client.on("connect", () => {
            setTimeout(() => resolve(client), 250);
        });
        openClients.push(client);
    });
}

function emitAck(
    client: ClientSocket,
    event: string,
    payload: unknown,
): Promise<{ error?: string }> {
    return new Promise((resolve) => {
        client.emit(event, payload, (res?: { error?: string }) =>
            resolve(res ?? {}),
        );
    });
}

function waitForEvent(
    client: ClientSocket,
    event: string,
    timeoutMs = 3000,
): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(
            () => reject(new Error(`timeout aguardando ${event}`)),
            timeoutMs,
        );
        client.once(event, (payload) => {
            clearTimeout(timer);
            resolve(payload);
        });
    });
}

async function waitForRoomMembership(
    roomId: string,
    socketId: string,
    present: boolean,
): Promise<void> {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
        const members = ioServer.sockets.adapter.rooms.get(roomId);
        if (Boolean(members?.has(socketId)) === present) return;
        await sleep(25);
    }
    throw new Error(
        `socket ${socketId} ${present ? "não entrou" : "não saiu"} da sala ${roomId}`,
    );
}

async function joinRoom(client: ClientSocket, roomId: string): Promise<void> {
    client.emit("join", roomId);
    if (!client.id) throw new Error("socket sem id");
    await waitForRoomMembership(roomId, client.id, true);
}

async function waitUntil(
    check: () => Promise<boolean>,
    timeoutMs = 3000,
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await check()) return;
        await sleep(25);
    }
    throw new Error("condição não atendida no tempo esperado");
}

beforeAll(async () => {
    await startTestDb();
    httpServer = createServer();
    ioServer = new SocketIOServer(httpServer, {
        transports: ["websocket"],
    });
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
    await stopTestDb();
});

beforeEach(async () => {
    await clearTestDb();
    resetRateLimitsForTests();
    counter = 0;
});

afterEach(() => {
    for (const client of openClients.splice(0)) {
        client.close();
    }
});

describe("socket: validação de payloads e autorização", () => {
    it("rejeita payloads inválidos de mensagem e resposta sem persistir", async () => {
        const alice = await createUser("Alice Val");
        const bob = await createUser("Bob Val");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = room._id.toString();
        const client = await connectClient(alice._id.toString());

        const empty = await emitAck(client, "message", {
            roomId,
            content: "",
            attachments: [],
        });
        expect(empty.error).toBe("Message cannot be empty.");

        const oversized = await emitAck(client, "message", {
            roomId,
            content: "a".repeat(2001),
            attachments: [],
        });
        expect(oversized.error).toBe(
            "Message must be at most 2000 characters.",
        );

        const invalidRoom = await emitAck(client, "message", {
            roomId: "not-an-id",
            content: "oi",
            attachments: [],
        });
        expect(invalidRoom.error).toBe("Invalid ID.");

        const invalidAttachment = await emitAck(client, "message", {
            roomId,
            content: "oi",
            attachments: [
                {
                    url: "not-a-url",
                    publicId: "p1",
                    filename: "a.txt",
                    mimetype: "text/plain",
                    size: 10,
                },
            ],
        });
        expect(invalidAttachment.error).toBe("Invalid URL.");

        const tooManyAttachments = await emitAck(client, "message", {
            roomId,
            content: "",
            attachments: Array.from({ length: 6 }, (_, i) => ({
                url: `https://example.com/${i}.txt`,
                publicId: `p${i}`,
                filename: `${i}.txt`,
                mimetype: "text/plain",
                size: 10,
            })),
        });
        expect(tooManyAttachments.error).toBe(
            "Maximum 5 attachments per message.",
        );

        const invalidReply = await emitAck(client, "reply", {
            roomId,
            parentId: "bad",
            content: "resposta",
            attachments: [],
        });
        expect(invalidReply.error).toBe("Invalid ID.");

        const emptyReply = await emitAck(client, "reply", {
            roomId,
            parentId: new mongoose.Types.ObjectId().toString(),
            content: "   ",
            attachments: [],
        });
        expect(emptyReply.error).toBe("Message cannot be empty.");

        expect(await Message.countDocuments({ room: room._id })).toBe(0);
    });

    it("rejeita payloads inválidos em edição, reação, fixação e limpeza", async () => {
        const alice = await createUser("Alice Acts");
        const room = await Room.create({
            type: "group",
            participants: [alice._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "original",
        });
        const roomId = room._id.toString();
        const messageId = message._id.toString();
        const client = await connectClient(alice._id.toString());

        const emptyEdit = await emitAck(client, "edit_message", {
            roomId,
            messageId,
            content: "  ",
        });
        expect(emptyEdit.error).toBe("Message cannot be empty.");

        const emptyEmoji = await emitAck(client, "toggle_reaction", {
            roomId,
            messageId,
            emoji: "",
        });
        expect(emptyEmoji.error).toBe("Emoji is required.");

        const longEmoji = await emitAck(client, "toggle_reaction", {
            roomId,
            messageId,
            emoji: "x".repeat(17),
        });
        expect(longEmoji.error).toBe("Invalid emoji.");

        const badPin = await emitAck(client, "pin_message", {
            roomId,
            messageId: "bad",
        });
        expect(badPin.error).toBe("Invalid ID.");

        const badUnpin = await emitAck(client, "unpin_message", {
            roomId: "bad",
            messageId,
        });
        expect(badUnpin.error).toBe("Invalid ID.");

        const badClear = await emitAck(client, "clear_conversation", {
            roomId: "bad",
        });
        expect(badClear.error).toBe("Invalid ID.");

        const stored = await Message.findById(messageId).lean();
        expect(stored?.content).toBe("original");
        expect(stored?.edited).toBe(false);
        expect(stored?.reactions).toEqual({});
        expect(await Message.countDocuments({ room: room._id })).toBe(1);
        const storedRoom = await Room.findById(roomId).lean();
        expect(storedRoom?.pinnedMessages).toHaveLength(0);
    });

    it("join só entra em salas das quais o usuário participa e leave remove", async () => {
        const owner = await createUser("Owner Join");
        const outsider = await createUser("Outsider Join");
        const privateRoom = await Room.create({
            type: "group",
            participants: [owner._id],
        });
        const ownRoom = await Room.create({
            type: "group",
            participants: [outsider._id],
        });
        const client = await connectClient(outsider._id.toString());
        if (!client.id) throw new Error("socket sem id");

        client.emit("join", privateRoom._id.toString());
        client.emit("join", "invalid-id");
        await sleep(150);
        expect(
            ioServer.sockets.adapter.rooms
                .get(privateRoom._id.toString())
                ?.has(client.id),
        ).toBeFalsy();

        await joinRoom(client, ownRoom._id.toString());
        client.emit("leave", ownRoom._id.toString());
        await waitForRoomMembership(ownRoom._id.toString(), client.id, false);
    });

    it("read_messages ignora não participante e marca lidas apenas na sala correta", async () => {
        const alice = await createUser("Alice Read");
        const bob = await createUser("Bob Read");
        const outsider = await createUser("Outsider Read");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "ler",
        });
        const roomId = room._id.toString();
        const messageId = message._id.toString();

        const outsiderClient = await connectClient(outsider._id.toString());
        outsiderClient.emit("read_messages", { roomId, messageIds: "bad" });
        outsiderClient.emit("read_messages", {
            roomId,
            messageIds: [messageId],
        });
        await sleep(150);
        expect(
            (await Message.findById(messageId).lean())?.readBy ?? [],
        ).toHaveLength(0);

        const bobClient = await connectClient(bob._id.toString());
        await joinRoom(bobClient, roomId);
        const readEvent = waitForEvent(bobClient, "messages_read");
        bobClient.emit("read_messages", { roomId, messageIds: [messageId] });

        const payload = (await readEvent) as {
            messageIds: string[];
            userId: string;
        };
        expect(payload).toEqual({
            messageIds: [messageId],
            userId: bob._id.toString(),
        });
        await waitUntil(async () => {
            const stored = await Message.findById(messageId).lean();
            return (stored?.readBy ?? []).some(
                (id) => id.toString() === bob._id.toString(),
            );
        });
        const storedRoom = await Room.findById(roomId).lean();
        const lastReadAt = storedRoom?.lastReadAt as unknown as
            | Record<string, Date | undefined>
            | undefined;
        expect(lastReadAt?.[bob._id.toString()]).toBeInstanceOf(Date);
        expect(lastReadAt?.[outsider._id.toString()]).toBeUndefined();
    });

    it("typing ignora não participante, transmite para a sala e aplica throttle", async () => {
        const alice = await createUser("Alice Typing");
        const bob = await createUser("Bob Typing");
        const outsider = await createUser("Outsider Typing");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = room._id.toString();

        const aliceClient = await connectClient(alice._id.toString());
        const bobClient = await connectClient(bob._id.toString());
        const outsiderClient = await connectClient(outsider._id.toString());
        await joinRoom(aliceClient, roomId);
        await joinRoom(bobClient, roomId);

        const received: unknown[] = [];
        bobClient.on("typing", (payload) => received.push(payload));

        outsiderClient.emit("typing", { roomId, isTyping: true });
        await sleep(150);
        expect(received).toHaveLength(0);

        aliceClient.emit("typing", { roomId, isTyping: true });
        await waitUntil(async () => received.length === 1);
        aliceClient.emit("typing", { roomId, isTyping: true });
        await sleep(150);
        expect(received).toHaveLength(1);
        expect(received[0]).toMatchObject({
            roomId,
            userId: alice._id.toString(),
            name: "Alice Typing",
            isTyping: true,
        });

        aliceClient.emit("typing", { roomId, isTyping: false });
        await waitUntil(async () => received.length === 2);
        expect(received[1]).toMatchObject({
            roomId,
            userId: alice._id.toString(),
            isTyping: false,
        });
    });

    it("delete_message ignora não autor e forMe de não participante", async () => {
        const alice = await createUser("Alice Delete");
        const bob = await createUser("Bob Delete");
        const outsider = await createUser("Outsider Delete");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "não apagar",
        });
        const roomId = room._id.toString();
        const messageId = message._id.toString();

        const bobClient = await connectClient(bob._id.toString());
        const outsiderClient = await connectClient(outsider._id.toString());
        await joinRoom(bobClient, roomId);

        bobClient.emit("delete_message", { roomId, messageId });
        outsiderClient.emit("delete_message", {
            roomId,
            messageId,
            forMe: true,
        });
        await sleep(200);

        const stored = await Message.findById(messageId).lean();
        expect(stored).not.toBeNull();
        expect(stored?.deletedFor ?? []).toHaveLength(0);

        bobClient.emit("delete_message", {
            roomId,
            messageId,
            forMe: true,
        });
        await waitUntil(async () => {
            const current = await Message.findById(messageId).lean();
            return (current?.deletedFor ?? []).some(
                (id) => id.toString() === bob._id.toString(),
            );
        });
        expect(await Message.findById(messageId).lean()).not.toBeNull();
    });

    it("clear_conversation exige participante e admin em grupo, mas libera DM", async () => {
        const owner = await createUser("Owner Clear");
        const member = await createUser("Member Clear");
        const outsider = await createUser("Outsider Clear");
        const group = await Room.create({
            type: "group",
            createdBy: owner._id,
            admins: [owner._id],
            participants: [owner._id, member._id],
        });
        await Message.create({
            sender: owner._id,
            room: group._id,
            content: "mensagem do grupo",
        });
        const groupId = group._id.toString();

        const ownerClient = await connectClient(owner._id.toString());
        const memberClient = await connectClient(member._id.toString());
        const outsiderClient = await connectClient(outsider._id.toString());
        await joinRoom(ownerClient, groupId);
        await joinRoom(memberClient, groupId);

        const outsiderAck = await emitAck(outsiderClient, "clear_conversation", {
            roomId: groupId,
        });
        expect(outsiderAck.error).toBe(
            "You are not a member of this conversation.",
        );
        const memberAck = await emitAck(memberClient, "clear_conversation", {
            roomId: groupId,
        });
        expect(memberAck.error).toBe(
            "Only the creator or admins can clear the conversation.",
        );
        expect(await Message.countDocuments({ room: group._id })).toBe(1);

        const clearedEvent = waitForEvent(memberClient, "conversation_cleared");
        const ownerAck = await emitAck(ownerClient, "clear_conversation", {
            roomId: groupId,
        });
        expect(ownerAck.error).toBeUndefined();
        expect(await clearedEvent).toEqual({ roomId: groupId });
        expect(await Message.countDocuments({ room: group._id })).toBe(0);

        const direct = await Room.create({
            type: "direct",
            participants: [owner._id, member._id],
        });
        await Message.create({
            sender: owner._id,
            room: direct._id,
            content: "mensagem direta",
        });
        await joinRoom(memberClient, direct._id.toString());
        const directAck = await emitAck(memberClient, "clear_conversation", {
            roomId: direct._id.toString(),
        });
        expect(directAck.error).toBeUndefined();
        expect(await Message.countDocuments({ room: direct._id })).toBe(0);
    });

    it("pin_message e unpin_message validam participante, duplicidade e limite", async () => {
        const owner = await createUser("Owner Pin");
        const member = await createUser("Member Pin");
        const outsider = await createUser("Outsider Pin");
        const room = await Room.create({
            type: "group",
            participants: [owner._id, member._id],
        });
        const message = await Message.create({
            sender: owner._id,
            room: room._id,
            content: "fixar",
        });
        const roomId = room._id.toString();
        const messageId = message._id.toString();

        const ownerClient = await connectClient(owner._id.toString());
        const memberClient = await connectClient(member._id.toString());
        const outsiderClient = await connectClient(outsider._id.toString());
        await joinRoom(ownerClient, roomId);
        await joinRoom(memberClient, roomId);

        const outsiderPin = await emitAck(outsiderClient, "pin_message", {
            roomId,
            messageId,
        });
        expect(outsiderPin.error).toBe(
            "You are not a member of this conversation.",
        );
        const outsiderUnpin = await emitAck(outsiderClient, "unpin_message", {
            roomId,
            messageId,
        });
        expect(outsiderUnpin.error).toBe(
            "You are not a member of this conversation.",
        );

        const pinnedEvent = waitForEvent(memberClient, "message_pinned");
        const pinAck = await emitAck(ownerClient, "pin_message", {
            roomId,
            messageId,
        });
        expect(pinAck.error).toBeUndefined();
        const pinned = (await pinnedEvent) as {
            roomId: string;
            message: { _id: string };
            pinnedBy: string;
        };
        expect(pinned.roomId).toBe(roomId);
        expect(pinned.message._id).toBe(messageId);
        expect(pinned.pinnedBy).toBe(owner._id.toString());

        const duplicate = await emitAck(ownerClient, "pin_message", {
            roomId,
            messageId,
        });
        expect(duplicate.error).toBe("Message already pinned.");

        const unpinnedEvent = waitForEvent(memberClient, "message_unpinned");
        const unpinAck = await emitAck(ownerClient, "unpin_message", {
            roomId,
            messageId,
        });
        expect(unpinAck.error).toBeUndefined();
        expect(await unpinnedEvent).toEqual({ roomId, messageId });

        const notPinned = await emitAck(ownerClient, "unpin_message", {
            roomId,
            messageId,
        });
        expect(notPinned.error).toBe("Message is not pinned.");

        await Room.updateOne(
            { _id: room._id },
            {
                $set: {
                    pinnedMessages: Array.from({ length: 10 }, () => ({
                        message: new mongoose.Types.ObjectId(),
                        pinnedBy: owner._id,
                        pinnedAt: new Date(),
                    })),
                },
            },
        );
        const limitAck = await emitAck(ownerClient, "pin_message", {
            roomId,
            messageId,
        });
        expect(limitAck.error).toBe("Limite de mensagens fixadas atingido.");
    });
});
