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
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type {
    ConversationMessageEvent,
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

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase()}-${counter}-smoke@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function auth(
    req: request.Test,
    user: { _id: unknown },
): request.Test {
    const token = signAccessToken(
        String(user._id),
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

function isInRoom(roomId: string, client: ClientSocket): boolean {
    return Boolean(
        ioServer.sockets.adapter.rooms
            .get(roomId)
            ?.has(socketIdOf(client)),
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

describe("early two-account realtime smoke (automated, real sockets)", () => {
    it("entrega hint sem sala ativa, isola terceiro, mantém message e bloqueia após saída", async () => {
        const alice = await createUser("Alice");
        const bob = await createUser("Bob");
        const carol = await createUser("Carol");
        const aliceId = String(alice._id);
        const bobId = String(bob._id);
        const room = await Room.create({
            type: "group",
            name: "Smoke Room",
            createdBy: alice._id,
            participants: [alice._id, bob._id],
            admins: [alice._id],
        });
        const roomId = String(room._id);
        await ConversationPreference.create({
            userId: bob._id,
            roomId: room._id,
            pinnedAt: new Date(),
            revision: 1,
        });

        const aliceChatTab = await connectClient(aliceId);
        const aliceOtherTab = await connectClient(aliceId);
        const bobTab = await connectClient(bobId);
        const carolTab = await connectClient(String(carol._id));
        await joinRoom(aliceChatTab, roomId);

        expect(isInRoom(roomId, bobTab)).toBe(false);
        expect(isInRoom(roomId, carolTab)).toBe(false);

        const aliceChatMessages = collect<{
            _id: string;
            content: string;
            room: string;
        }>(aliceChatTab, "message");
        const aliceChatHints = collect<ConversationMessageEvent>(
            aliceChatTab,
            "conversation:message",
        );
        const aliceOtherHints = collect<ConversationMessageEvent>(
            aliceOtherTab,
            "conversation:message",
        );
        const bobMessages = collect(bobTab, "message");
        const bobHints = collect<ConversationMessageEvent>(
            bobTab,
            "conversation:message",
        );
        const carolMessages = collect(carolTab, "message");
        const carolHints = collect(carolTab, "conversation:message");

        const content = "mensagem de smoke entre duas contas";
        const ack = await emitMessage(aliceChatTab, roomId, content);
        expect(ack.error).toBeUndefined();

        await waitUntil(
            () =>
                bobHints.length === 1 &&
                aliceOtherHints.length === 1 &&
                aliceChatMessages.length === 1 &&
                aliceChatHints.length === 1,
        );
        await sleep(200);

        expect(carolMessages).toHaveLength(0);
        expect(carolHints).toHaveLength(0);
        expect(bobMessages).toHaveLength(0);
        expect(bobHints[0]).toEqual({
            roomId,
            messageId: aliceChatMessages[0]._id,
            sender: { _id: aliceId, name: "Alice", avatar: "" },
            preview: content,
            createdAt: expect.any(String),
            mentionedUserIds: [],
        });
        expect(aliceOtherHints[0]).toEqual(bobHints[0]);
        expect(aliceChatHints[0]).toEqual(bobHints[0]);
        expect(aliceChatMessages[0].content).toBe(content);
        expect(aliceChatMessages[0].room).toBe(roomId);
        expect(aliceChatMessages[0]._id).toBe(bobHints[0].messageId);

        const bobList = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        const bobRoom = bobList.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(bobRoom).toMatchObject({
            _id: roomId,
            unreadCount: 1,
            mentionUnreadCount: 0,
            lastMessagePreview: content,
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: false,
            },
            revision: 1,
        });
        const carolList = await auth(
            request(app).get("/api/rooms"),
            carol,
        );
        expect(
            carolList.body.some(
                (item: { _id: string }) => item._id === roomId,
            ),
        ).toBe(false);

        await joinRoom(bobTab, roomId);
        expect(isInRoom(roomId, bobTab)).toBe(true);
        const bobRemoved = collect<ConversationRemovedEvent>(
            bobTab,
            "conversation:removed",
        );
        bobMessages.length = 0;
        bobHints.length = 0;

        const leave = await auth(
            request(app).post(`/api/rooms/${roomId}/leave`),
            bob,
        ).send({});
        expect(leave.status).toBe(200);
        await waitUntil(() => bobRemoved.length === 1);
        expect(bobRemoved[0]).toEqual({ roomId, reason: "left" });
        expect(isInRoom(roomId, bobTab)).toBe(false);
        expect(
            await ConversationPreference.countDocuments({
                userId: bob._id,
                roomId: room._id,
            }),
        ).toBe(0);

        const afterLeave = "mensagem após saída do Bob";
        const ack2 = await emitMessage(aliceChatTab, roomId, afterLeave);
        expect(ack2.error).toBeUndefined();
        await waitUntil(() =>
            aliceChatMessages.some(
                (message) => message.content === afterLeave,
            ),
        );
        await sleep(200);
        expect(bobMessages).toHaveLength(0);
        expect(bobHints).toHaveLength(0);
        expect(carolMessages).toHaveLength(0);
        expect(carolHints).toHaveLength(0);

        const bobRoomsAfter = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        expect(
            bobRoomsAfter.body.some(
                (item: { _id: string }) => item._id === roomId,
            ),
        ).toBe(false);
    });
});
