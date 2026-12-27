import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import ReadLog from "../models/ReadLog";
import roomRoutes from "../routes/rooms";
import messageRoutes from "../routes/messages";
import friendRoutes from "../routes/friends";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

vi.mock("../services/email", () => ({
    sendEmailChangeConfirmation: vi.fn().mockResolvedValue(undefined),
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendAlreadyRegisteredEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
}));

function createApp() {
    const app = express();
    app.use(express.json());
    app.use("/api/rooms", roomRoutes);
    app.use("/api/messages", messageRoutes);
    app.use("/api/friends", friendRoutes);
    app.use(errorHandler);
    return app;
}

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function token(user: { _id: unknown }) {
    return signAccessToken(String(user._id), String(new mongoose.Types.ObjectId()));
}

beforeAll(async () => {
    await startTestDb();
}, 180_000);
afterAll(async () => {
    await stopTestDb();
}, 30_000);
beforeEach(async () => {
    await clearTestDb();
});

describe("rotas de salas", () => {
    it("executa criação, edição, membros, admins, entrada e saída de grupos", async () => {
        const app = createApp();
        const [u1, u2, u3, u4] = await Promise.all([
            createUser("Ana", "ana@test.com"),
            createUser("Bob", "bob@test.com"),
            createUser("Caio", "caio@test.com"),
            createUser("Duda", "duda@test.com"),
        ]);
        const t1 = token(u1);
        const auth = (req: request.Test, t = t1) =>
            req.set("Authorization", `Bearer ${t}`);

        expect(
            (await auth(request(app).post("/api/rooms/direct")).send({ userId: String(u1._id) })).status,
        ).toBe(400);
        expect(
            (await auth(request(app).post("/api/rooms/direct")).send({ userId: "bad" })).status,
        ).toBe(400);

        const direct = await auth(request(app).post("/api/rooms/direct")).send({
            userId: String(u2._id),
        });
        expect(direct.status).toBe(201);
        const directAgain = await auth(request(app).post("/api/rooms/direct")).send({
            userId: String(u2._id),
        });
        expect(directAgain.status).toBe(200);

        const group = await auth(request(app).post("/api/rooms/group")).send({
            name: "Estudos",
            description: "Grupo de estudos",
            participantIds: [String(u2._id)],
            visibility: "public",
        });
        expect(group.status).toBe(201);
        const groupId = group.body._id as string;

        expect((await auth(request(app).get("/api/rooms"))).status).toBe(200);
        expect(
            (
                await auth(request(app).put(`/api/rooms/${groupId}`)).send({
                    name: "Estudos 2",
                    description: "Atualizado",
                })
            ).status,
        ).toBe(200);
        expect(
            (
                await auth(request(app).patch(`/api/rooms/${groupId}/visibility`)).send({
                    visibility: "private",
                })
            ).status,
        ).toBe(200);
        expect(
            (
                await auth(request(app).patch(`/api/rooms/${groupId}/visibility`)).send({
                    visibility: "public",
                })
            ).status,
        ).toBe(200);

        const list = await auth(request(app).get("/api/rooms/public?sort=name&page=1&limit=10"), token(u3));
        expect(list.status).toBe(200);
        const preview = await auth(request(app).get(`/api/rooms/public/${groupId}`), token(u3));
        expect(preview.status).toBe(200);
        const join = await auth(request(app).post(`/api/rooms/${groupId}/join`), token(u3));
        expect(join.status).toBe(200);
        const joinAgain = await auth(request(app).post(`/api/rooms/${groupId}/join`), token(u3));
        expect(joinAgain.status).toBe(200);
        expect(joinAgain.body.alreadyMember).toBe(true);

        expect(
            (
                await auth(request(app).post(`/api/rooms/${groupId}/members`)).send({
                    userId: String(u4._id),
                })
            ).status,
        ).toBe(200);
        expect(
            (await auth(request(app).delete(`/api/rooms/${groupId}/members/${u4._id}`))).status,
        ).toBe(200);
        expect(
            (
                await auth(request(app).post(`/api/rooms/${groupId}/admins`)).send({
                    userId: String(u2._id),
                })
            ).status,
        ).toBe(200);
        expect(
            (await auth(request(app).delete(`/api/rooms/${groupId}/admins/${u2._id}`))).status,
        ).toBe(200);
        expect((await auth(request(app).get(`/api/rooms/${groupId}/pinned`))).status).toBe(200);
        expect((await auth(request(app).put(`/api/rooms/${groupId}/avatar`))).status).toBe(400);
        expect((await auth(request(app).delete(`/api/rooms/${groupId}/avatar`))).status).toBe(200);

        expect(
            (await auth(request(app).delete(`/api/rooms/${groupId}`), token(u3))).status,
        ).toBe(403);
        expect((await auth(request(app).delete(`/api/rooms/${groupId}`))).status).toBe(200);
        expect(
            (await auth(request(app).delete(`/api/rooms/${direct.body._id}`))).status,
        ).toBe(200);

        expect((await auth(request(app).get("/api/rooms/not-an-id/pinned"))).status).toBe(400);
        expect(
            (
                await auth(request(app).get("/api/rooms/public")).query({
                    page: "0",
                })
            ).status,
        ).toBe(400);
    });
});

describe("rotas de mensagens", () => {
    it("cobre histórico, busca, thread, leitura, exportação e anexos inválidos", async () => {
        const app = createApp();
        const [u1, u2, u3] = await Promise.all([
            createUser("Ana", "ana@test.com"),
            createUser("Bob", "bob@test.com"),
            createUser("Eve", "eve@test.com"),
        ]);
        const room = await Room.create({
            type: "group",
            name: "Time",
            createdBy: u1._id,
            participants: [u1._id, u2._id],
        });
        const parent = await Message.create({
            room: room._id,
            sender: u2._id,
            content: "mensagem hello",
            type: "text",
        });
        await Message.create({
            room: room._id,
            sender: u1._id,
            content: "resposta",
            type: "text",
            parentMessage: parent._id,
        });
        const sessionId = new mongoose.Types.ObjectId();
        await ReadLog.create({
            messageId: parent._id,
            userId: u1._id,
            sessionId,
            roomId: room._id,
            readAt: new Date(),
        });
        const t1 = signAccessToken(String(u1._id), String(sessionId));
        const auth = (req: request.Test, t = t1) =>
            req.set("Authorization", `Bearer ${t}`);
        const roomId = String(room._id);

        const history = await auth(request(app).get(`/api/messages/${roomId}?limit=10`));
        expect(history.status).toBe(200);
        expect(Array.isArray(history.body.messages)).toBe(true);

        expect(
            (await auth(request(app).get(`/api/messages/${roomId}?limit=10`), token(u3))).status,
        ).toBe(403);
        expect((await auth(request(app).get(`/api/messages/${roomId}/search?q=hello`))).status).toBe(200);
        expect((await auth(request(app).get(`/api/messages/${roomId}/search?filter=mentions`))).status).toBe(200);
        expect((await auth(request(app).get("/api/messages/search?q=hello"))).status).toBe(200);
        expect((await auth(request(app).get("/api/messages/search"))).status).toBe(400);
        expect((await auth(request(app).get(`/api/messages/${roomId}/thread/${parent._id}`))).status).toBe(200);
        expect((await auth(request(app).get(`/api/messages/${roomId}/thread/bad`))).status).toBe(400);
        expect((await auth(request(app).get(`/api/messages/${parent._id}/read-details`))).status).toBe(200);
        expect((await auth(request(app).get("/api/messages/not-an-id/read-details"))).status).toBe(400);

        const exported = await auth(request(app).get(`/api/messages/${roomId}/export`));
        expect(exported.status).toBe(200);
        expect(exported.headers["content-type"]).toContain("application/pdf");

        expect((await auth(request(app).post(`/api/messages/${roomId}/attachments`))).status).toBe(400);
        const badFile = await auth(request(app).post(`/api/messages/${roomId}/attachments`)).attach(
            "files",
            Buffer.from("not allowed"),
            { filename: "file.exe", contentType: "application/octet-stream" },
        );
        expect(badFile.status).toBe(400);
    });
});

describe("rotas de amizades", () => {
    it("lista, aceita, rejeita, cancela e remove amizades", async () => {
        const app = createApp();
        const [u1, u2, u3, u4] = await Promise.all([
            createUser("Ana", "ana@test.com"),
            createUser("Bob", "bob@test.com"),
            createUser("Caio", "caio@test.com"),
            createUser("Duda", "duda@test.com"),
        ]);
        const t1 = token(u1);
        const t2 = token(u2);
        const t3 = token(u3);
        const auth = (req: request.Test, t = t1) =>
            req.set("Authorization", `Bearer ${t}`);

        expect(
            (await auth(request(app).post("/api/friends/requests")).send({ userId: "bad" })).status,
        ).toBe(400);
        expect(
            (await auth(request(app).post("/api/friends/requests")).send({ userId: String(u1._id) })).status,
        ).toBe(400);

        const sent = await auth(request(app).post("/api/friends/requests")).send({
            userId: String(u2._id),
        });
        expect(sent.status).toBe(201);
        expect((await auth(request(app).get("/api/friends/requests?direction=outgoing"))).status).toBe(200);
        const incoming = await auth(request(app).get("/api/friends/requests"), t2);
        expect(incoming.status).toBe(200);
        const requestId = incoming.body.requests[0].requestId as string;

        expect((await auth(request(app).get(`/api/friends/${u2._id}/state`))).status).toBe(200);
        expect((await auth(request(app).get(`/api/friends/states?ids=${u2._id}`))).status).toBe(200);
        expect((await auth(request(app).post(`/api/friends/requests/${requestId}/accept`), t2)).status).toBe(200);
        expect((await auth(request(app).get("/api/friends?q=Bob"))).status).toBe(200);
        expect((await auth(request(app).delete(`/api/friends/${u2._id}`))).status).toBe(200);

        await auth(request(app).post("/api/friends/requests")).send({ userId: String(u3._id) });
        const u3Incoming = await auth(request(app).get("/api/friends/requests"), t3);
        expect(
            (
                await auth(
                    request(app).post(`/api/friends/requests/${u3Incoming.body.requests[0].requestId}/reject`),
                    t3,
                )
            ).status,
        ).toBe(200);

        await auth(request(app).post("/api/friends/requests")).send({ userId: String(u4._id) });
        const outgoing = await auth(request(app).get("/api/friends/requests?direction=outgoing"));
        expect(
            (
                await auth(
                    request(app).delete(`/api/friends/requests/${outgoing.body.requests[0].requestId}`),
                )
            ).status,
        ).toBe(200);

        expect((await auth(request(app).get("/api/friends/not-an-id/state"))).status).toBe(400);
        expect((await auth(request(app).delete("/api/friends/not-an-id"))).status).toBe(400);
        expect((await auth(request(app).post("/api/friends/requests/not-an-id/accept"))).status).toBe(400);
    });
});
