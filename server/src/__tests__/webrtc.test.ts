import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, type Socket as ClientSocket } from "socket.io-client";
import type { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import webrtcHandler from "../socket/webrtcHandler";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

let httpServer: Server;
let ioServer: SocketIOServer;
let port: number;
const clients: ClientSocket[] = [];

type SocketUser = { userId?: string };

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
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

function call<T>(
    client: ClientSocket,
    event: string,
    data: unknown,
): Promise<T> {
    return new Promise((resolve) => {
        client.emit(event, data, resolve);
    });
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
});

describe("webrtcHandler", () => {
    it("valida chamadas, autoriza participantes e retransmite sinais", async () => {
        const u1 = await createUser("Ana", "ana@test.com");
        const u2 = await createUser("Bob", "bob@test.com");
        const u3 = await createUser("Eve", "eve@test.com");
        const u4 = await createUser("Caio", "caio@test.com");
        const direct = await Room.create({
            type: "direct",
            participants: [u1._id, u2._id],
        });
        const group = await Room.create({
            type: "group",
            participants: [u1._id, u2._id],
        });
        const ids = {
            u1: u1._id.toString(),
            u2: u2._id.toString(),
            u3: u3._id.toString(),
            u4: u4._id.toString(),
            direct: direct._id.toString(),
            group: group._id.toString(),
        };

        const c1 = await connect(ids.u1);
        const c2 = await connect(ids.u2);
        const c3 = await connect(ids.u3);

        expect(
            await call<{ error?: string }>(c1, "call:initiate", {
                roomId: "invalid",
                calleeId: ids.u2,
                callType: "video",
            }),
        ).toHaveProperty("error");
        expect(
            await call<{ error?: string }>(c1, "call:initiate", {
                roomId: ids.direct,
                calleeId: ids.u1,
                callType: "audio",
            }),
        ).toEqual({ error: "Invalid call." });
        expect(
            await call<{ error?: string }>(c1, "call:initiate", {
                roomId: ids.group,
                calleeId: ids.u2,
                callType: "audio",
            }),
        ).toEqual({ error: "Room not found." });
        expect(
            await call<{ error?: string }>(c3, "call:initiate", {
                roomId: ids.direct,
                calleeId: ids.u2,
                callType: "audio",
            }),
        ).toEqual({ error: "Acesso negado." });

        const incomingPromise = waitFor<{
            callId: string;
            callerId: string;
            callType: string;
        }>(c2, "call:incoming");
        const started = await call<{ callId: string; error?: string }>(
            c1,
            "call:initiate",
            {
                roomId: ids.direct,
                calleeId: ids.u2,
                callType: "video",
            },
        );
        expect(started.error).toBeUndefined();
        const incoming = await incomingPromise;
        expect(incoming).toMatchObject({
            callId: started.callId,
            callerId: ids.u1,
            callType: "video",
        });

        expect(
            await call<{ error?: string }>(c1, "call:initiate", {
                roomId: ids.direct,
                calleeId: ids.u2,
                callType: "video",
            }),
        ).toEqual({ error: "You are already in a call." });
        expect(
            await call<{ error?: string }>(c3, "call:initiate", {
                roomId: ids.direct,
                calleeId: ids.u4,
                callType: "video",
            }),
        ).toEqual({ error: "Acesso negado." });
        expect(
            await call<{ error?: string }>(c3, "call:initiate", {
                roomId: ids.u2,
                calleeId: ids.u4,
                callType: "video",
            }),
        ).toEqual({ error: "Room not found." });
        const otherDirect = await Room.create({
            type: "direct",
            participants: [u3._id, u4._id],
        });
        expect(
            await call<{ error?: string }>(c3, "call:initiate", {
                roomId: otherDirect._id.toString(),
                calleeId: ids.u2,
                callType: "audio",
            }),
        ).toEqual({ error: "The user is already in another call." });

        expect(
            await call<{ error?: string }>(c3, "call:accept", {
                callId: started.callId,
                calleeId: ids.u2,
            }),
        ).toEqual({ error: "Call not found." });
        expect(
            await call<{ error?: string }>(c2, "call:accept", {
                callId: "missing",
                calleeId: ids.u2,
            }),
        ).toEqual({ error: "Call not found." });

        const acceptedPromise = waitFor<{
            callId: string;
            calleeId: string;
            callType: string;
            roomId: string;
        }>(c1, "call:accepted");
        await expect(
            call(c2, "call:accept", {
                callId: started.callId,
                calleeId: ids.u2,
            }),
        ).resolves.toEqual({});
        await expect(acceptedPromise).resolves.toEqual({
            callId: started.callId,
            calleeId: ids.u2,
            callType: "video",
            roomId: ids.direct,
        });

        const offerPromise = waitFor<{
            callId: string;
            roomId: string;
            from: string;
            payload: unknown;
        }>(c2, "webrtc:offer");
        c1.emit("webrtc:offer", {
            callId: started.callId,
            targetId: ids.u2,
            payload: { type: "offer", sdp: "v=0" },
        });
        await expect(offerPromise).resolves.toEqual({
            callId: started.callId,
            roomId: ids.direct,
            from: ids.u1,
            payload: { type: "offer", sdp: "v=0" },
        });

        const answerPromise = waitFor<{ from: string; payload: unknown }>(
            c1,
            "webrtc:answer",
        );
        c2.emit("webrtc:answer", {
            callId: started.callId,
            targetId: ids.u1,
            payload: { type: "answer", sdp: "v=1" },
        });
        await expect(answerPromise).resolves.toMatchObject({
            from: ids.u2,
            payload: { type: "answer", sdp: "v=1" },
        });

        const candidatePromise = waitFor<{ payload: unknown }>(
            c2,
            "webrtc:ice-candidate",
        );
        c1.emit("webrtc:ice-candidate", {
            callId: started.callId,
            targetId: ids.u2,
            payload: { candidate: "candidate:1", sdpMLineIndex: 0 },
        });
        await expect(candidatePromise).resolves.toMatchObject({
            payload: { candidate: "candidate:1", sdpMLineIndex: 0 },
        });

        // Sinais inválidos, de não participantes ou com alvo errado são ignorados.
        c3.emit("webrtc:offer", {
            callId: started.callId,
            targetId: ids.u1,
            payload: { type: "offer", sdp: "x" },
        });
        c1.emit("webrtc:offer", {
            callId: started.callId,
            targetId: ids.u3,
            payload: { type: "offer", sdp: "x" },
        });
        c1.emit("webrtc:offer", { invalid: true });
        c1.emit("webrtc:offer", {
            callId: "missing",
            targetId: ids.u2,
            payload: { type: "offer", sdp: "x" },
        });
        c3.emit("call:end", { callId: started.callId });
        c1.emit("call:end", { invalid: true });

        const endedPromise = waitFor<{ callId: string; roomId: string }>(
            c2,
            "call:ended",
        );
        await expect(
            call(c1, "call:end", { callId: started.callId }),
        ).resolves.toEqual({});
        await expect(endedPromise).resolves.toEqual({
            callId: started.callId,
            roomId: ids.direct,
        });
        c1.emit("call:end", { callId: started.callId });
        c1.emit("call:end", { invalid: true });

        const secondIncoming = waitFor<{ callId: string }>(c2, "call:incoming");
        const second = await call<{ callId: string }>(c1, "call:initiate", {
            roomId: ids.direct,
            calleeId: ids.u2,
            callType: "audio",
        });
        await secondIncoming;

        c2.emit("call:reject", { callId: second.callId, calleeId: ids.u1 });
        c2.emit("call:reject", { invalid: true });
        c3.emit("call:reject", { callId: second.callId, calleeId: ids.u3 });
        const rejectedPromise = waitFor<{ callId: string; roomId: string }>(
            c1,
            "call:rejected",
        );
        expect(
            await call(c2, "call:reject", {
                callId: second.callId,
                calleeId: ids.u2,
            }),
        ).toEqual({});
        await expect(rejectedPromise).resolves.toEqual({
            callId: second.callId,
            roomId: ids.direct,
        });
    }, 20_000);
});
