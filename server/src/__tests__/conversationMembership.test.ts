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
import bcrypt from "bcryptjs";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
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
import { emitSystemMessage } from "../services/systemMessages";
import { deleteAccount } from "../services/user";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type {
    ConversationRemovedEvent,
    MessageAck,
} from "../../../shared/types";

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

async function createUser(name: string, hashed = false) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, "-")}-${counter}-mem@test.com`,
        publicId: generatePublicId(),
        password: hashed
            ? await bcrypt.hash("password123", 4)
            : "password123",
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

function emitMessage(
    client: ClientSocket,
    roomId: string,
    content: string,
): Promise<MessageAck> {
    return new Promise((resolve) => {
        client.emit(
            "message",
            { roomId, content, attachments: [] },
            (res: MessageAck) => resolve(res ?? {}),
        );
    });
}

function isInRoom(roomId: string, socketId: string): boolean {
    return Boolean(
        ioServer.sockets.adapter.rooms.get(roomId)?.has(socketId),
    );
}

async function createPreference(
    userId: string,
    roomId: string,
    overrides: Record<string, unknown> = {},
) {
    return ConversationPreference.create({
        userId: new mongoose.Types.ObjectId(userId),
        roomId: new mongoose.Types.ObjectId(roomId),
        pinnedAt: new Date(),
        revision: 1,
        ...overrides,
    });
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
});

afterEach(() => {
    for (const client of openClients.splice(0)) {
        client.close();
    }
    vi.restoreAllMocks();
});

describe("membership removal realtime and cleanup", () => {
    it("força saída da sala, emite conversation:removed e limpa preferência ao sair do grupo", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "group",
            name: "Leave Group",
            createdBy: alice._id,
            participants: [alice._id, bob._id],
            admins: [alice._id],
        });
        const roomId = String(room._id);
        await createPreference(aliceId, roomId);
        await createPreference(bobId, roomId);

        const aliceClient = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        await joinRoom(aliceClient, roomId);
        await joinRoom(bobClient, roomId);

        const aliceRoomUpdates = collect(aliceClient, "room_updated");
        const aliceMessages = collect<{
            type?: string;
            content?: string;
        }>(aliceClient, "message");
        const aliceHints = collect(aliceClient, "conversation:message");
        const bobRemoved = collect<ConversationRemovedEvent>(
            bobClient,
            "conversation:removed",
        );
        const bobRoomUpdates = collect(bobClient, "room_updated");
        const bobMessages = collect<{
            type?: string;
            content?: string;
        }>(bobClient, "message");
        const bobHints = collect(bobClient, "conversation:message");

        const leave = await auth(
            request(app).post(`/api/rooms/${roomId}/leave`),
            bob,
        ).send({});
        expect(leave.status).toBe(200);

        await waitUntil(
            () =>
                bobRemoved.length === 1 &&
                aliceRoomUpdates.length >= 1,
        );
        expect(bobRemoved[0]).toEqual({
            roomId,
            reason: "left",
        });
        await waitUntil(
            () =>
                aliceMessages.some((message) =>
                    message.content?.includes("left the group"),
                ),
        );

        expect(isInRoom(roomId, socketIdOf(bobClient))).toBe(false);
        expect(isInRoom(roomId, socketIdOf(aliceClient))).toBe(true);
        expect(
            await ConversationPreference.countDocuments({
                userId: bob._id,
                roomId: room._id,
            }),
        ).toBe(0);
        expect(
            await ConversationPreference.countDocuments({
                userId: alice._id,
                roomId: room._id,
            }),
        ).toBe(1);
        await sleep(200);
        expect(bobRoomUpdates).toHaveLength(0);
        expect(bobMessages).toHaveLength(0);

        const ack = await emitMessage(
            aliceClient,
            roomId,
            "mensagem após saída",
        );
        expect(ack.error).toBeUndefined();
        await waitUntil(() =>
            aliceMessages.some(
                (message) =>
                    message.content === "mensagem após saída",
            ),
        );
        await waitUntil(() => aliceHints.length >= 1);
        await sleep(200);
        expect(bobMessages).toHaveLength(0);
        expect(bobHints).toHaveLength(0);

        const bobRooms = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        expect(
            bobRooms.body.some(
                (item: { _id: string }) => item._id === roomId,
            ),
        ).toBe(false);
        const aliceRooms = await auth(
            request(app).get("/api/rooms"),
            alice,
        );
        const aliceRoom = aliceRooms.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(aliceRoom.preferences.pinned).toBe(true);
        expect(aliceRoom.revision).toBe(1);
    });

    it("remove membro pela administração com reason removed e mantém participante ativo", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "group",
            name: "Remove Member",
            createdBy: alice._id,
            participants: [alice._id, bob._id],
            admins: [alice._id],
        });
        const roomId = String(room._id);
        await createPreference(aliceId, roomId);
        await createPreference(bobId, roomId);

        const aliceClient = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        await joinRoom(aliceClient, roomId);
        await joinRoom(bobClient, roomId);

        const aliceRoomUpdates = collect(aliceClient, "room_updated");
        const aliceMessages = collect<{ content?: string }>(
            aliceClient,
            "message",
        );
        const bobRemoved = collect<ConversationRemovedEvent>(
            bobClient,
            "conversation:removed",
        );
        const bobMessages = collect(bobClient, "message");
        const bobHints = collect(bobClient, "conversation:message");

        const remove = await auth(
            request(
                app,
            ).delete(`/api/rooms/${roomId}/members/${bobId}`),
            alice,
        );
        expect(remove.status).toBe(200);

        await waitUntil(
            () =>
                bobRemoved.length === 1 &&
                aliceRoomUpdates.length >= 1,
        );
        expect(bobRemoved[0]).toEqual({
            roomId,
            reason: "removed",
        });
        expect(isInRoom(roomId, socketIdOf(bobClient))).toBe(false);
        expect(isInRoom(roomId, socketIdOf(aliceClient))).toBe(true);
        expect(
            await ConversationPreference.countDocuments({
                userId: bob._id,
                roomId: room._id,
            }),
        ).toBe(0);
        expect(
            await ConversationPreference.countDocuments({
                userId: alice._id,
                roomId: room._id,
            }),
        ).toBe(1);

        const ack = await emitMessage(
            aliceClient,
            roomId,
            "mensagem após remoção",
        );
        expect(ack.error).toBeUndefined();
        await waitUntil(() =>
            aliceMessages.some(
                (message) =>
                    message.content === "mensagem após remoção",
            ),
        );
        await sleep(200);
        expect(bobMessages).toHaveLength(0);
        expect(bobHints).toHaveLength(0);
    });

    it("delete de DM remove apenas a cópia do solicitante e para eventos de sala", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "direct",
            participants: [alice._id, bob._id],
        });
        const roomId = String(room._id);
        await createPreference(aliceId, roomId);
        await createPreference(bobId, roomId);

        const aliceClient = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        await joinRoom(aliceClient, roomId);
        await joinRoom(bobClient, roomId);

        const aliceRoomUpdates = collect(aliceClient, "room_updated");
        const aliceMessages = collect<{ content?: string }>(
            aliceClient,
            "message",
        );
        const aliceHints = collect(aliceClient, "conversation:message");
        const bobRemoved = collect<ConversationRemovedEvent>(
            bobClient,
            "conversation:removed",
        );
        const bobRoomUpdates = collect(bobClient, "room_updated");
        const bobMessages = collect(bobClient, "message");
        const bobHints = collect(bobClient, "conversation:message");

        const remove = await auth(
            request(app).delete(`/api/rooms/${roomId}`),
            bob,
        );
        expect(remove.status).toBe(200);

        await waitUntil(
            () =>
                bobRemoved.length === 1 &&
                aliceRoomUpdates.length === 1,
        );
        expect(bobRemoved[0]).toEqual({
            roomId,
            reason: "deleted",
        });
        expect(isInRoom(roomId, socketIdOf(bobClient))).toBe(false);
        expect(isInRoom(roomId, socketIdOf(aliceClient))).toBe(true);
        const roomAfter = await Room.findById(roomId).lean();
        expect(roomAfter).not.toBeNull();
        expect(
            (roomAfter?.participants ?? []).map(String),
        ).toEqual([aliceId]);
        expect(
            await ConversationPreference.countDocuments({
                userId: bob._id,
                roomId: room._id,
            }),
        ).toBe(0);
        expect(
            await ConversationPreference.countDocuments({
                userId: alice._id,
                roomId: room._id,
            }),
        ).toBe(1);

        const bobRooms = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        expect(
            bobRooms.body.some(
                (item: { _id: string }) => item._id === roomId,
            ),
        ).toBe(false);
        const aliceRooms = await auth(
            request(app).get("/api/rooms"),
            alice,
        );
        const aliceRoom = aliceRooms.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(aliceRoom.preferences.pinned).toBe(true);

        await sleep(150);
        expect(bobRoomUpdates).toHaveLength(0);

        const ack = await emitMessage(
            aliceClient,
            roomId,
            "dm restante",
        );
        expect(ack.error).toBeUndefined();
        await waitUntil(() =>
            aliceMessages.some(
                (message) => message.content === "dm restante",
            ),
        );
        await sleep(200);
        expect(bobRoomUpdates).toHaveLength(0);
        expect(bobMessages).toHaveLength(0);
        expect(bobHints).toHaveLength(0);
        expect(aliceHints.length).toBeGreaterThanOrEqual(1);
    });

    it("delete permanente de grupo limpa todas as preferências e notifica todos", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const room = await Room.create({
            type: "group",
            name: "Delete Group",
            createdBy: alice._id,
            participants: [alice._id, bob._id],
            admins: [alice._id],
        });
        const roomId = String(room._id);
        await createPreference(aliceId, roomId);
        await createPreference(bobId, roomId);

        const aliceClient = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        await joinRoom(aliceClient, roomId);
        await joinRoom(bobClient, roomId);

        const aliceDeleted = collect(aliceClient, "room_deleted");
        const bobDeleted = collect(bobClient, "room_deleted");
        const aliceRemoved = collect<ConversationRemovedEvent>(
            aliceClient,
            "conversation:removed",
        );
        const bobRemoved = collect<ConversationRemovedEvent>(
            bobClient,
            "conversation:removed",
        );

        const remove = await auth(
            request(app).delete(`/api/rooms/${roomId}`),
            alice,
        );
        expect(remove.status).toBe(200);

        await waitUntil(
            () =>
                aliceRemoved.length === 1 &&
                bobRemoved.length === 1 &&
                aliceDeleted.length === 1 &&
                bobDeleted.length === 1,
        );
        expect(aliceRemoved[0]).toEqual({
            roomId,
            reason: "deleted",
        });
        expect(bobRemoved[0]).toEqual({
            roomId,
            reason: "deleted",
        });
        expect(aliceDeleted[0]).toBe(roomId);
        expect(bobDeleted[0]).toBe(roomId);
        expect(isInRoom(roomId, socketIdOf(aliceClient))).toBe(false);
        expect(isInRoom(roomId, socketIdOf(bobClient))).toBe(false);
        expect(
            await ConversationPreference.countDocuments({
                roomId: room._id,
            }),
        ).toBe(0);
        expect(await Room.findById(roomId).lean()).toBeNull();
    });

    it("delete de conta remove preferências, tira sockets dos grupos e deleta DMs", async () => {
        const alice = await createUser("Alice", true);
        const bob = await createUser("Bob");
        const aliceId = userIdOf(alice);
        const bobId = userIdOf(bob);
        const group = await Room.create({
            type: "group",
            name: "Account Group",
            createdBy: alice._id,
            participants: [alice._id, bob._id],
            admins: [alice._id],
        });
        const direct = await Room.create({
            type: "direct",
            participants: [alice._id, bob._id],
        });
        const groupId = String(group._id);
        const dmId = String(direct._id);
        await createPreference(aliceId, groupId);
        await createPreference(bobId, groupId);
        await createPreference(aliceId, dmId);
        await createPreference(bobId, dmId);

        const aliceClient = await connectClient(aliceId);
        const bobClient = await connectClient(bobId);
        await joinRoom(aliceClient, groupId);
        await joinRoom(aliceClient, dmId);
        await joinRoom(bobClient, groupId);
        await joinRoom(bobClient, dmId);

        const aliceRemoved = collect<ConversationRemovedEvent>(
            aliceClient,
            "conversation:removed",
        );
        const bobRemoved = collect<ConversationRemovedEvent>(
            bobClient,
            "conversation:removed",
        );

        await deleteAccount(aliceId, "password123");

        await waitUntil(
            () =>
                aliceRemoved.length === 2 &&
                bobRemoved.length === 1,
        );
        expect(aliceRemoved).toEqual(
            expect.arrayContaining([
                { roomId: dmId, reason: "deleted" },
                { roomId: groupId, reason: "removed" },
            ]),
        );
        expect(bobRemoved[0]).toEqual({
            roomId: dmId,
            reason: "deleted",
        });
        expect(isInRoom(groupId, socketIdOf(aliceClient))).toBe(false);
        expect(isInRoom(dmId, socketIdOf(aliceClient))).toBe(false);
        expect(isInRoom(dmId, socketIdOf(bobClient))).toBe(false);
        expect(isInRoom(groupId, socketIdOf(bobClient))).toBe(true);

        expect(await Room.findById(dmId).lean()).toBeNull();
        const groupAfter = await Room.findById(groupId).lean();
        expect(groupAfter).not.toBeNull();
        expect(
            (groupAfter?.participants ?? []).map(String),
        ).toEqual([bobId]);
        expect(
            await ConversationPreference.countDocuments({
                userId: alice._id,
            }),
        ).toBe(0);
        expect(
            await ConversationPreference.countDocuments({
                userId: bob._id,
                roomId: direct._id,
            }),
        ).toBe(0);
        expect(
            await ConversationPreference.countDocuments({
                userId: bob._id,
                roomId: group._id,
            }),
        ).toBe(1);

        const bobRooms = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        expect(
            bobRooms.body.map((item: { _id: string }) => item._id),
        ).toEqual([groupId]);
        expect(bobRooms.body[0].preferences.pinned).toBe(true);

        const aliceGroupMessages = collect(aliceClient, "message");
        const bobGroupMessages = collect<{
            type?: string;
            content?: string;
        }>(bobClient, "message");
        await emitSystemMessage(groupId, "grupo permanece ativo");
        await waitUntil(() =>
            bobGroupMessages.some(
                (message) =>
                    message.content === "grupo permanece ativo",
            ),
        );
        await sleep(150);
        expect(aliceGroupMessages).toHaveLength(0);
    });
});
