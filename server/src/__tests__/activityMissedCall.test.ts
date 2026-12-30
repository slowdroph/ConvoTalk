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
import { createServer, type Server } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, type Socket as ClientSocket } from "socket.io-client";
import type { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import Activity from "../models/Activity";
import webrtcHandler from "../socket/webrtcHandler";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type { ActivityItemPayload } from "../../../shared/types";

let httpServer: Server;
let ioServer: SocketIOServer;
let port: number;
let counter = 0;
const clients: ClientSocket[] = [];

type SocketUser = { userId?: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase()}-${counter}-mc@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function connect(userId: string): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
        const client = ioc(`http://localhost:${port}`, {
            transports: ["websocket"],
            auth: { userId },
            forceNew: true,
        });
        clients.push(client);
        client.once("connect", () => resolve(client));
        client.once("connect_error", reject);
    });
}

function waitFor<T>(client: ClientSocket, event: string): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(
            () => reject(new Error(`timeout waiting for ${event}`)),
            3000,
        );
        client.once(event, (payload: T) => {
            clearTimeout(timer);
            resolve(payload);
        });
    });
}

function call<T>(client: ClientSocket, event: string, data: unknown): Promise<T> {
    return new Promise((resolve) => {
        client.emit(event, data, resolve);
    });
}

function collect<T>(client: ClientSocket, event: string): T[] {
    const events: T[] = [];
    client.on(event, (payload: T) => events.push(payload));
    return events;
}

async function setupDirect() {
    const caller = await createUser("Caller");
    const callee = await createUser("Callee");
    const room = await Room.create({
        type: "direct",
        participants: [caller._id, callee._id],
    });
    return {
        caller,
        callee,
        room,
        callerId: String(caller._id),
        calleeId: String(callee._id),
        roomId: String(room._id),
    };
}

async function startOfferedCall(
    callerClient: ClientSocket,
    calleeClient: ClientSocket,
    roomId: string,
    calleeId: string,
    callType: "audio" | "video" = "video",
) {
    const incomingPromise = waitFor<{ callId: string }>(
        calleeClient,
        "call:incoming",
    );
    const started = await call<{ callId?: string; error?: string }>(
        callerClient,
        "call:initiate",
        { roomId, calleeId, callType },
    );
    expect(started.error).toBeUndefined();
    const incoming = await incomingPromise;
    expect(incoming.callId).toBe(started.callId);
    return started.callId!;
}

beforeAll(async () => {
    await startTestDb();
    httpServer = createServer();
    ioServer = new SocketIOServer(httpServer, {
        transports: ["websocket"],
    });
    ioServer.use((socket, next) => {
        (socket as unknown as SocketUser).userId = (
            socket.handshake.auth as { userId: string }
        ).userId;
        next();
    });
    ioServer.on("connection", (socket) => {
        const userId = (socket as unknown as SocketUser).userId!;
        addUserSocket(userId, socket.id);
        socket.on("disconnect", () => {
            removeUserSocket(userId, socket.id);
        });
    });
    webrtcHandler(ioServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
});

afterAll(async () => {
    clients.forEach((client) => client.disconnect());
    await new Promise<void>((resolve) => ioServer.close(() => resolve()));
    await stopTestDb();
});

beforeEach(async () => {
    await clearTestDb();
    counter = 0;
});

afterEach(() => {
    for (const client of clients.splice(0)) {
        client.disconnect();
    }
    vi.restoreAllMocks();
});

describe("narrow missed-call Activity lifecycle", () => {
    it("records one missed_call when a caller ends an offered call before accept", async () => {
        const { callerId, calleeId, roomId } = await setupDirect();
        const callerClient = await connect(callerId);
        const calleeClient = await connect(calleeId);
        const calleeActivity = collect<ActivityItemPayload>(
            calleeClient,
            "activity:new",
        );
        const callerActivity = collect<ActivityItemPayload>(
            callerClient,
            "activity:new",
        );
        const calleeEnded = collect(calleeClient, "call:ended");
        const callerEnded = collect(callerClient, "call:ended");

        const callId = await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
            "audio",
        );
        const endAck = await call<{ error?: string }>(
            callerClient,
            "call:end",
            { callId },
        );
        expect(endAck).toEqual({});
        await sleep(200);
        expect(calleeEnded).toEqual([{ callId, roomId }]);
        expect(callerEnded).toEqual([{ callId, roomId }]);

        const rows = await Activity.find({ type: "missed_call" }).lean();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            recipient: expect.anything(),
            actor: expect.anything(),
            type: "missed_call",
            room: expect.anything(),
            message: null,
            friendship: null,
            callType: "audio",
            dedupeKey: `missed_call:${callId}`,
            readAt: null,
        });
        expect(String(rows[0].recipient)).toBe(calleeId);
        expect(String(rows[0].actor)).toBe(callerId);
        expect(String(rows[0].room)).toBe(roomId);

        expect(calleeActivity).toHaveLength(1);
        expect(calleeActivity[0]).toMatchObject({
            type: "missed_call",
            callType: "audio",
            target: { kind: "room", roomId },
        });
        expect(callerActivity).toHaveLength(0);

        // Repeated end with the same callId after removal creates nothing.
        callerClient.emit("call:end", { callId });
        await sleep(150);
        expect(await Activity.countDocuments()).toBe(1);
        expect(calleeActivity).toHaveLength(1);
    });

    it("does not record when the callee is offline or has no registered socket", async () => {
        const { callerId, calleeId, roomId } = await setupDirect();
        const callerClient = await connect(callerId);
        const started = await call<{ callId?: string; error?: string }>(
            callerClient,
            "call:initiate",
            { roomId, calleeId, callType: "video" },
        );
        expect(started.error).toBeUndefined();
        const ack = await call<{ error?: string }>(callerClient, "call:end", {
            callId: started.callId,
        });
        expect(ack).toEqual({});
        await sleep(150);
        expect(await Activity.countDocuments()).toBe(0);
    });

    it("does not record on callee end before accept, reject, accept-then-end, unknown call or wrong sender", async () => {
        const { callerId, calleeId, roomId } = await setupDirect();
        const callerClient = await connect(callerId);
        const calleeClient = await connect(calleeId);

        // Callee end before accept.
        const calleeEndCallId = await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
        );
        await call(calleeClient, "call:end", { callId: calleeEndCallId });
        await sleep(100);

        // Reject.
        const rejectCallId = await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
        );
        await call(calleeClient, "call:reject", {
            callId: rejectCallId,
            calleeId,
        });
        await sleep(100);

        // Accept then caller end.
        const acceptCallId = await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
        );
        await call(calleeClient, "call:accept", {
            callId: acceptCallId,
            calleeId,
        });
        await call(callerClient, "call:end", { callId: acceptCallId });
        await sleep(100);

        // Unknown call id.
        callerClient.emit("call:end", {
            callId: "00000000-0000-4000-8000-000000000000",
        });

        // A third participant cannot end someone else's call.
        const outsider = await createUser("Outsider");
        const outsiderClient = await connect(String(outsider._id));
        const outsiderCallId = await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
        );
        outsiderClient.emit("call:end", { callId: outsiderCallId });
        await call(calleeClient, "call:end", { callId: outsiderCallId });
        await sleep(150);
        expect(await Activity.countDocuments()).toBe(0);
    });

    it("does not record when a callee disconnect grace timeout ends the call", async () => {
        const { callerId, calleeId, roomId } = await setupDirect();
        const callerClient = await connect(callerId);
        const calleeClient = await connect(calleeId);
        await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
        );
        calleeClient.disconnect();
        await sleep(7500);
        expect(await Activity.countDocuments()).toBe(0);
    }, 15_000);

    it("keeps call end and ack behavior when Activity write fails", async () => {
        const { callerId, calleeId, roomId } = await setupDirect();
        const callerClient = await connect(callerId);
        const calleeClient = await connect(calleeId);
        const calleeEnded = collect(calleeClient, "call:ended");
        const calleeActivity = collect(calleeClient, "activity:new");
        vi.spyOn(Activity, "create").mockRejectedValue(
            Object.assign(new Error("SECRET_WRITE_FAIL"), {
                name: "MongoServerError",
                code: 121,
            }),
        );
        const callId = await startOfferedCall(
            callerClient,
            calleeClient,
            roomId,
            calleeId,
        );
        const ack = await call<{ error?: string }>(callerClient, "call:end", {
            callId,
        });
        expect(ack).toEqual({});
        await sleep(200);
        expect(calleeEnded).toEqual([{ callId, roomId }]);
        expect(await Activity.countDocuments()).toBe(0);
        expect(calleeActivity).toHaveLength(0);
    });
});
