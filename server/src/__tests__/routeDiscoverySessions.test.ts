import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import User from "../models/User";
import Session from "../models/Session";
import userRoutes from "../routes/users";
import sessionRoutes from "../routes/sessions";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

function createApp() {
    const app = express();
    app.use(express.json());
    app.use("/api/users", userRoutes);
    app.use("/api/sessions", sessionRoutes);
    app.use(errorHandler);
    return app;
}

async function createUser(
    name: string,
    email: string,
    extra: Record<string, unknown> = {},
) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
        ...extra,
    });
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

describe("rotas de busca e descoberta de usuários", () => {
    it("busca, sugere e descobre usuários com filtros validados", async () => {
        const app = createApp();
        const [alice, bob] = await Promise.all([
            createUser("Alice", "alice@test.com", {
                country: "BR",
                city: "São Paulo",
                lastSeen: new Date(),
                languages: ["pt"],
            }),
            createUser("Bob Silva", "bob@test.com", {
                country: "US",
                city: "New York",
                lastSeen: new Date(),
                languages: ["en"],
            }),
        ]);
        const token = signAccessToken(String(alice._id), "session-1");
        const auth = (req: request.Test) =>
            req.set("Authorization", `Bearer ${token}`);

        expect(
            (await request(app).get("/api/users/search?q=Bob")).status,
        ).toBe(401);

        const search = await auth(
            request(app).get("/api/users/search?q=Bob"),
        );
        expect(search.status).toBe(200);
        expect(search.body.some((u: { name: string }) => u.name === "Bob Silva"))
            .toBe(true);
        expect(
            (
                await auth(
                    request(app).get(
                        `/api/users/search?q=%23${bob.publicId.toLowerCase()}`,
                    ),
                )
            ).status,
        ).toBe(200);
        expect(
            (await auth(request(app).get("/api/users/search?q=Bo"))).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).get("/api/users/search?q=bob@test.com"),
                )
            ).status,
        ).toBe(400);

        const suggestions = await auth(
            request(app).get("/api/users/suggestions?limit=5"),
        );
        expect(suggestions.status).toBe(200);
        expect(Array.isArray(suggestions.body)).toBe(true);

        const discover = await auth(
            request(app).get(
                "/api/users/discover?country=br&city=São Paulo&languages=pt&sort=name&limit=5",
            ),
        );
        expect(discover.status).toBe(200);
        expect(Array.isArray(discover.body.users)).toBe(true);
        expect(
            (
                await auth(
                    request(app).get("/api/users/discover?city=São Paulo"),
                )
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).get("/api/users/discover?sort=invalid"),
                )
            ).status,
        ).toBe(400);
    });

    it("oculta falhas internas das buscas", async () => {
        const app = createApp();
        const token = signAccessToken("64b7f0f0f0f0f0f0f0f0f0f0", "session-1");
        const response = await request(app)
            .get("/api/users/search?q=Bob")
            .set("Authorization", `Bearer ${token}`);
        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });
});

describe("rotas de sessões", () => {
    it("lista, bloqueia sessão atual e encerra sessões remotas", async () => {
        const app = createApp();
        const user = await createUser("Alice", "alice@test.com");
        const [current, other, third] = await Promise.all(
            ["token-1", "token-2", "token-3"].map(
                (token, index) =>
                    Session.create({
                        _id: new mongoose.Types.ObjectId(),
                        userId: user._id,
                        token,
                        deviceType: index === 0 ? "web" : "mobile",
                        lastActiveAt: new Date(Date.now() - index * 1000),
                    }),
            ),
        );
        const token = signAccessToken(
            String(user._id),
            current._id.toString(),
        );
        const auth = (req: request.Test) =>
            req.set("Authorization", `Bearer ${token}`);

        expect((await request(app).get("/api/sessions")).status).toBe(401);
        const list = await auth(request(app).get("/api/sessions"));
        expect(list.status).toBe(200);
        expect(list.body.sessions).toHaveLength(3);
        expect(
            list.body.sessions.filter((s: { current: boolean }) => s.current),
        ).toHaveLength(1);

        expect(
            (
                await auth(
                    request(app).delete(
                        `/api/sessions/${current._id.toString()}`,
                    ),
                )
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).delete("/api/sessions/not-an-id"),
                )
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).delete(
                        `/api/sessions/${other._id.toString()}`,
                    ),
                )
            ).status,
        ).toBe(200);
        expect(
            (
                await auth(
                    request(app).delete(
                        `/api/sessions/${other._id.toString()}`,
                    ),
                )
            ).status,
        ).toBe(404);

        const all = await auth(request(app).delete("/api/sessions"));
        expect(all.status).toBe(200);
        expect(String(third._id)).toBeTruthy();
        const remaining = await Session.findById(current._id).lean();
        expect(remaining).not.toBeNull();
        expect(await Session.countDocuments()).toBe(1);
    });
});
