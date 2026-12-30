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
import { io as ioc, type Socket as ClientSocket } from "socket.io-client";
import type { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import Activity from "../models/Activity";
import activityRoutes from "../routes/activity";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { socketAuth } from "../middleware/socketAuth";
import { setSocketIO } from "../config/io";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type {
    ActivityPagePayload,
    ActivityReadPayload,
    ActivityUnreadCountPayload,
} from "../../../shared/types";

vi.mock("../services/email", () => ({
    sendEmailChangeConfirmation: vi.fn().mockResolvedValue(undefined),
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendAlreadyRegisteredEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
}));

let app: express.Express;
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
        email: `${name.toLowerCase()}-${counter}-activity@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function tokenOf(user: { _id: unknown }) {
    return signAccessToken(
        String(user._id),
        String(new mongoose.Types.ObjectId()),
    );
}

function auth(req: request.Test, user: { _id: unknown }) {
    return req.set("Authorization", `Bearer ${tokenOf(user)}`);
}

async function connectClient(userId: string): Promise<ClientSocket> {
    const client = ioc(`http://localhost:${port}`, {
        transports: ["websocket"],
        auth: { token: tokenOf({ _id: userId }) },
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
    return client;
}

function collect<T>(client: ClientSocket, event: string): T[] {
    const events: T[] = [];
    client.on(event, (payload: T) => events.push(payload));
    return events;
}

function createApp() {
    const instance = express();
    instance.use(express.json());
    instance.use("/api/activity", activityRoutes);
    instance.use(errorHandler);
    return instance;
}

async function seedGroupActivity(
    userIds: mongoose.Types.ObjectId[],
    actorId: mongoose.Types.ObjectId,
    count = 1,
) {
    const room = await Room.create({
        type: "group",
        name: "Activity Group",
        participants: [actorId, ...userIds],
    });
    const rows = [];
    for (const userId of userIds) {
        for (let index = 0; index < count; index++) {
            rows.push({
                recipient: userId,
                actor: actorId,
                type: "group_added" as const,
                room: room._id,
                dedupeKey: `group_added:${room._id}:${userId}:${index}`,
                readAt: null,
            });
        }
    }
    await Activity.insertMany(rows);
    return { room, rows: await Activity.find().sort({ _id: 1 }).lean() };
}

beforeAll(async () => {
    await startTestDb();
    app = createApp();
    httpServer = createServer();
    ioServer = new SocketIOServer(httpServer, { transports: ["websocket"] });
    setSocketIO(ioServer);
    ioServer.use(socketAuth);
    ioServer.on("connection", (socket) => {
        const userId = socket.userId!;
        addUserSocket(userId, socket.id);
        socket.on("disconnect", () => {
            removeUserSocket(userId, socket.id);
        });
    });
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
    counter = 0;
});

afterEach(() => {
    for (const client of openClients.splice(0)) {
        client.close();
    }
    vi.restoreAllMocks();
});

describe("Activity API auth and validation", () => {
    it("requires authentication on all Activity routes", async () => {
        const list = await request(app).get("/api/activity");
        expect(list.status).toBe(401);
        const count = await request(app).get("/api/activity/unread-count");
        expect(count.status).toBe(401);
        const read = await request(app)
            .post("/api/activity/read")
            .send({ all: true });
        expect(read.status).toBe(401);
    });

    it("rejects strict query and body validation errors without mutating state", async () => {
        const user = await createUser("Validator");
        const actor = await createUser("ActorValidator");
        await seedGroupActivity([user._id], actor._id);

        const invalidListUrls = [
            "/api/activity?limit=0",
            "/api/activity?limit=31",
            "/api/activity?limit=abc",
            "/api/activity?filter=bad",
            "/api/activity?cursor=not%20valid!",
            "/api/activity?cursor=",
            "/api/activity?recipient=000000000000000000000000",
            `/api/activity?userId=${user._id}`,
        ];
        for (const url of invalidListUrls) {
            const response = await auth(request(app).get(url), user);
            expect(response.status, url).toBe(400);
            expect(response.body).toEqual(
                expect.objectContaining({
                    success: false,
                    error: expect.objectContaining({
                        code: "VALIDATION_ERROR",
                    }),
                }),
            );
        }

        const invalidCountQuery = await auth(
            request(app).get(`/api/activity/unread-count?userId=${user._id}`),
            user,
        );
        expect(invalidCountQuery.status).toBe(400);

        const ids = Array.from(
            { length: 51 },
            () => new mongoose.Types.ObjectId().toString(),
        );
        const invalidBodies: unknown[] = [
            {},
            { ids: [] },
            { ids: ["bad-id"] },
            { all: false },
            { all: true, ids: [new mongoose.Types.ObjectId().toString()] },
            { ids: [new mongoose.Types.ObjectId().toString()], extra: true },
            { ids },
        ];
        // Duplicate IDs are explicitly invalid.
        const duplicateId = new mongoose.Types.ObjectId().toString();
        invalidBodies.push({ ids: [duplicateId, duplicateId] });

        for (const body of invalidBodies) {
            const response = await auth(
                request(app).post("/api/activity/read"),
                user,
            ).send(body as object);
            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.error.code).toBe("VALIDATION_ERROR");
        }

        const stillUnread = await Activity.countDocuments({
            recipient: user._id,
            readAt: null,
        });
        expect(stillUnread).toBe(1);
    });
});

describe("Activity API recipient isolation, shapes and read events", () => {
    it("scopes list, count and read to the authenticated recipient and emits matching read events", async () => {
        const alice = await createUser("AliceApi");
        const bob = await createUser("BobApi");
        const actor = await createUser("ActorApi");
        await seedGroupActivity([alice._id, bob._id], actor._id, 2);

        const aliceTab1 = await connectClient(String(alice._id));
        const aliceTab2 = await connectClient(String(alice._id));
        const bobClient = await connectClient(String(bob._id));
        await sleep(100);
        const aliceTab1Events = collect<ActivityReadPayload>(
            aliceTab1,
            "activity:read",
        );
        const aliceTab2Events = collect<ActivityReadPayload>(
            aliceTab2,
            "activity:read",
        );
        const bobEvents = collect<ActivityReadPayload>(
            bobClient,
            "activity:read",
        );

        const aliceList = await auth(
            request(app).get("/api/activity?limit=10&filter=all"),
            alice,
        );
        expect(aliceList.status).toBe(200);
        const page = aliceList.body as ActivityPagePayload;
        expect(Object.keys(page).sort()).toEqual(
            ["items", "nextCursor", "unreadCount", "unreadCountComplete"].sort(),
        );
        expect(page.items).toHaveLength(2);
        expect(
            page.items.every((item) => !("recipient" in item)),
        ).toBe(true);
        expect(page.items.every((item) => item.type === "group_added")).toBe(
            true,
        );
        expect(page.nextCursor).toBeNull();
        expect(page.unreadCount).toBe(2);
        expect(page.unreadCountComplete).toBe(true);
        const aliceIds = page.items.map((item) => item.id);
        const bobRows = await Activity.find({ recipient: bob._id }).lean();
        const bobIds = bobRows.map((row) => String(row._id));
        expect(aliceIds.some((id) => bobIds.includes(id))).toBe(false);

        const bobList = await auth(request(app).get("/api/activity"), bob);
        expect(bobList.status).toBe(200);
        expect((bobList.body as ActivityPagePayload).items).toHaveLength(2);

        const aliceCount = await auth(
            request(app).get("/api/activity/unread-count"),
            alice,
        );
        expect(aliceCount.status).toBe(200);
        expect(aliceCount.body).toEqual({
            unreadCount: 2,
            unreadCountComplete: true,
        } satisfies ActivityUnreadCountPayload);

        const bobCount = await auth(
            request(app).get("/api/activity/unread-count"),
            bob,
        );
        expect(bobCount.body).toEqual({
            unreadCount: 2,
            unreadCountComplete: true,
        });

        const mixedRead = await auth(
            request(app).post("/api/activity/read"),
            alice,
        ).send({
            ids: [
                aliceIds[0],
                bobIds[0],
                new mongoose.Types.ObjectId().toString(),
            ],
        });
        expect(mixedRead.status).toBe(200);
        expect(Object.keys(mixedRead.body).sort()).toEqual(
            ["ids", "unreadCount", "unreadCountComplete"].sort(),
        );
        expect(mixedRead.body).toEqual({
            ids: [aliceIds[0]],
            unreadCount: 1,
            unreadCountComplete: true,
        });
        await sleep(150);
        expect(aliceTab1Events).toEqual([mixedRead.body]);
        expect(aliceTab2Events).toEqual([mixedRead.body]);
        expect(bobEvents).toHaveLength(0);
        expect(
            await Activity.countDocuments({ recipient: bob._id, readAt: null }),
        ).toBe(2);
        expect(
            await Activity.countDocuments({
                recipient: alice._id,
                readAt: null,
            }),
        ).toBe(1);

        const repeated = await auth(
            request(app).post("/api/activity/read"),
            alice,
        ).send({ ids: [aliceIds[0]] });
        expect(repeated.status).toBe(200);
        expect(repeated.body).toEqual({
            ids: [],
            unreadCount: 1,
            unreadCountComplete: true,
        });
        await sleep(150);
        expect(aliceTab1Events).toHaveLength(2);
        expect(aliceTab1Events[1]).toEqual(repeated.body);
        expect(aliceTab2Events[1]).toEqual(repeated.body);

        const allRead = await auth(
            request(app).post("/api/activity/read"),
            alice,
        ).send({ all: true });
        expect(allRead.status).toBe(200);
        expect(Object.keys(allRead.body).sort()).toEqual(
            ["through", "unreadCount", "unreadCountComplete"].sort(),
        );
        expect(typeof allRead.body.through).toBe("string");
        expect(Number.isNaN(Date.parse(allRead.body.through))).toBe(false);
        expect(allRead.body.unreadCount).toBe(0);
        expect(allRead.body.unreadCountComplete).toBe(true);
        await sleep(150);
        expect(aliceTab1Events).toHaveLength(3);
        expect(aliceTab1Events[2]).toEqual(allRead.body);
        expect(aliceTab2Events[2]).toEqual(allRead.body);
        expect(bobEvents).toHaveLength(0);
        expect(
            await Activity.countDocuments({ recipient: bob._id, readAt: null }),
        ).toBe(2);

        const through = new Date(allRead.body.through).getTime();
        await Activity.create({
            recipient: alice._id,
            actor: actor._id,
            type: "group_added",
            room: bobRows[0].room,
            dedupeKey: `after-through:${Date.now()}`,
            readAt: null,
            createdAt: new Date(through + 2000),
        });
        const afterCount = await auth(
            request(app).get("/api/activity/unread-count"),
            alice,
        );
        expect(afterCount.body).toEqual({
            unreadCount: 1,
            unreadCountComplete: true,
        });
        const unreadList = await auth(
            request(app).get("/api/activity?filter=unread&limit=30"),
            alice,
        );
        expect(
            (unreadList.body as ActivityPagePayload).items.map(
                (item) => item.type,
            ),
        ).toEqual(["group_added"]);
        expect((unreadList.body as ActivityPagePayload).unreadCount).toBe(1);
    });

    it("does not emit activity:read or fabricate counts when count recomputation fails", async () => {
        const alice = await createUser("AliceFailure");
        const actor = await createUser("ActorFailure");
        const { rows } = await seedGroupActivity([alice._id], actor._id);
        const client = await connectClient(String(alice._id));
        await sleep(100);
        const events = collect<ActivityReadPayload>(client, "activity:read");

        const findSpy = vi
            .spyOn(Activity, "find")
            .mockImplementationOnce(() => {
                throw new Error("SECRET_COUNT_FAILURE");
            });

        const response = await auth(
            request(app).post("/api/activity/read"),
            alice,
        ).send({ ids: [String(rows[0]._id)] });
        findSpy.mockRestore();
        expect(response.status).toBe(500);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: "INTERNAL_SERVER_ERROR",
                message: "Failed to mark activity as read.",
            },
        });
        expect(JSON.stringify(response.body)).not.toContain("SECRET");
        expect(
            await Activity.findById(rows[0]._id).lean(),
        ).toMatchObject({ readAt: expect.any(Date) });
        await sleep(200);
        expect(events).toHaveLength(0);
    });
});
