import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import express from "express";
import request from "supertest";
import bcrypt from "bcryptjs";
import User from "../models/User";
import userRoutes from "../routes/user";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { enqueueEmail } from "../services/emailQueue";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

const cloudinaryMock = vi.hoisted(() => ({
    upload: vi.fn().mockResolvedValue({
        secure_url:
            "https://res.cloudinary.com/demo/image/upload/chat_app_profilePhoto/avatar.png",
    }),
    destroy: vi.fn().mockResolvedValue({ result: "ok" }),
}));

vi.mock("../services/email", () => ({
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendAlreadyRegisteredEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
    sendEmailChangeConfirmation: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../services/emailQueue", () => ({
    enqueueEmail: vi.fn(),
    startEmailQueue: vi.fn(),
    stopEmailQueue: vi.fn(),
}));

vi.mock("../config/cloudinary", () => ({
    default: {
        uploader: {
            upload: cloudinaryMock.upload,
            destroy: cloudinaryMock.destroy,
        },
    },
}));

function createApp() {
    const app = express();
    app.use(express.json());
    app.use("/api/user", userRoutes);
    app.use(errorHandler);
    return app;
}

async function createUser(
    name: string,
    email: string,
    verified = true,
) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: await bcrypt.hash("password123", 10),
        verified,
    });
}

function token(user: { _id: unknown }) {
    return signAccessToken(String(user._id), "session-1");
}

beforeAll(async () => {
    await startTestDb();
}, 180_000);

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
    cloudinaryMock.upload.mockClear();
    cloudinaryMock.destroy.mockClear();
    vi.mocked(enqueueEmail).mockClear();
});

describe("rotas de usuário", () => {
    it("cobre perfil, status, localização, sobre, senha, avatar e bloqueios", async () => {
        const app = createApp();
        const [alice, bob, charlie] = await Promise.all([
            createUser("Alice", "alice@test.com"),
            createUser("Bob", "bob@test.com"),
            createUser("Charlie", "charlie@test.com"),
        ]);
        const aliceToken = token(alice);
        const auth = (req: request.Test, t = aliceToken) =>
            req.set("Authorization", `Bearer ${t}`);

        expect((await request(app).get("/api/user/me")).status).toBe(401);
        const me = await auth(request(app).get("/api/user/me"));
        expect(me.status).toBe(200);
        expect(me.body.email).toBe("alice@test.com");
        expect(me.body.password).toBeUndefined();

        expect(
            (await auth(request(app).get(`/api/user/${bob._id}/status`))).status,
        ).toBe(200);
        expect(
            (await auth(request(app).get("/api/user/not-an-id/status"))).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).get(
                        "/api/user/64b7f0f0f0f0f0f0f0f0f0f0/status",
                    ),
                )
            ).status,
        ).toBe(404);
        expect(
            (await auth(request(app).get(`/api/user/${bob._id}/profile`))).status,
        ).toBe(200);

        expect(
            (
                await auth(request(app).put("/api/user/profile")).send({
                    name: "A",
                    email: "alice@test.com",
                })
            ).status,
        ).toBe(400);
        const updatedName = await auth(request(app).put("/api/user/profile")).send({
            name: "Alice Silva",
            email: "alice@test.com",
        });
        expect(updatedName.status).toBe(200);
        expect(updatedName.body.name).toBe("Alice Silva");

        expect(
            (
                await auth(request(app).put("/api/user/profile")).send({
                    name: "Alice Silva",
                    email: "charlie@test.com",
                    currentPassword: "password123",
                })
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(request(app).put("/api/user/profile")).send({
                    name: "Alice Silva",
                    email: "alice2@test.com",
                    currentPassword: "wrong-password",
                })
            ).status,
        ).toBe(401);
        const changedEmail = await auth(
            request(app).put("/api/user/profile"),
        ).send({
            name: "Alice Silva",
            email: "alice2@test.com",
            currentPassword: "password123",
        });
        expect(changedEmail.status).toBe(200);
        expect(changedEmail.body.emailChanged).toBe(true);
        expect(changedEmail.body.emailPending).toBe(true);

        const emailJobs = vi
            .mocked(enqueueEmail)
            .mock.calls.map((call) => call[0])
            .filter((job) => job.kind === "emailChange");
        expect(emailJobs).toHaveLength(1);
        const job = emailJobs[0] as { token: string };
        expect(
            (
                await request(app)
                    .post("/api/user/confirm-email-change")
                    .send({ token: "invalid" })
            ).status,
        ).toBe(400);
        const confirmed = await request(app)
            .post("/api/user/confirm-email-change")
            .send({ token: job.token });
        expect(confirmed.status).toBe(200);
        const storedAlice = await User.findById(alice._id).lean();
        expect(storedAlice?.email).toBe("alice2@test.com");

        const unverified = await createUser(
            "Novo",
            "novo@test.com",
            false,
        );
        const unverifiedToken = token(unverified);
        expect(
            (
                await auth(
                    request(app).put("/api/user/location"),
                    unverifiedToken,
                ).send({ country: "BR", city: "São Paulo" })
            ).status,
        ).toBe(403);
        expect(
            (
                await auth(
                    request(app).put("/api/user/status"),
                    unverifiedToken,
                ).send({ status: "Oi" })
            ).status,
        ).toBe(403);
        expect(
            (
                await auth(request(app).put("/api/user/status")).send({
                    status: "x".repeat(101),
                })
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).put("/api/user/location"),
                ).send({ country: "Brasil", city: "São Paulo" })
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(request(app).put("/api/user/location")).send({
                    country: "BR",
                    city: "São Paulo",
                })
            ).status,
        ).toBe(200);
        expect(
            (
                await auth(request(app).put("/api/user/status")).send({
                    status: "  Disponível  ",
                })
            ).status,
        ).toBe(200);

        expect(
            (
                await auth(request(app).put("/api/user/about")).send({
                    bio: "Olá",
                    interests: ["invalid-interest"],
                })
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(request(app).put("/api/user/about")).send({
                    bio: "  Sobre mim  ",
                    interests: [],
                    languages: ["pt"],
                    languageLevels: { en: "fluent" },
                })
            ).status,
        ).toBe(400);
        const about = await auth(request(app).put("/api/user/about")).send({
            bio: "  Sobre mim  ",
            interests: [],
            country: "BR",
            city: "São Paulo",
            status: "Disponível",
            languages: ["pt"],
            languageLevels: { pt: "fluent" },
        });
        expect(about.status).toBe(200);
        expect(about.body.bio).toBe("Sobre mim");

        expect(
            (
                await auth(request(app).put("/api/user/password")).send({
                    currentPassword: "wrong",
                    newPassword: "newpassword123",
                })
            ).status,
        ).toBe(401);
        expect(
            (
                await auth(request(app).put("/api/user/password")).send({
                    currentPassword: "password123",
                    newPassword: "newpassword123",
                })
            ).status,
        ).toBe(200);
        expect(
            (
                await auth(request(app).put("/api/user/preferences")).send({
                    language: "en",
                })
            ).status,
        ).toBe(200);

        expect(
            (await auth(request(app).put("/api/user/avatar"))).status,
        ).toBe(400);
        const avatar = await auth(request(app).put("/api/user/avatar")).attach(
            "avatar",
            Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
            { filename: "avatar.jpg", contentType: "image/jpeg" },
        );
        expect(avatar.status).toBe(200);
        expect(avatar.body.avatar).toContain("res.cloudinary.com");
        expect(
            (await auth(request(app).delete("/api/user/avatar"))).status,
        ).toBe(200);
        expect(
            (await auth(request(app).delete("/api/user/avatar"))).status,
        ).toBe(400);
        expect(cloudinaryMock.upload).toHaveBeenCalledTimes(1);
        expect(cloudinaryMock.destroy).toHaveBeenCalledWith(
            "chat_app_profilePhoto/avatar",
        );

        expect(
            (await auth(request(app).get("/api/user/blocked"))).status,
        ).toBe(200);
        expect(
            (await auth(request(app).post(`/api/user/${alice._id}/block`)))
                .status,
        ).toBe(400);
        expect(
            (await auth(request(app).post("/api/user/not-an-id/block"))).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).post(
                        "/api/user/64b7f0f0f0f0f0f0f0f0f0f0/block",
                    ),
                )
            ).status,
        ).toBe(404);
        expect(
            (await auth(request(app).post(`/api/user/${bob._id}/block`)))
                .status,
        ).toBe(200);
        expect(
            (await auth(request(app).post(`/api/user/${bob._id}/block`)))
                .status,
        ).toBe(409);
        const blocked = await auth(request(app).get("/api/user/blocked"));
        expect(blocked.status).toBe(200);
        expect(blocked.body.blockedUsers).toHaveLength(1);
        expect(
            (await auth(request(app).post("/api/user/not-an-id/block")))
                .status,
        ).toBe(400);
        expect(
            (await auth(request(app).delete("/api/user/not-an-id/block"))).status,
        ).toBe(400);
        expect(
            (await auth(request(app).delete(`/api/user/${bob._id}/block`)))
                .status,
        ).toBe(200);

        expect(
            (
                await auth(request(app).delete("/api/user/account")).send({
                    password: "short",
                })
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(request(app).delete("/api/user/account")).send({
                    password: "wrong-password",
                })
            ).status,
        ).toBe(401);
        expect(
            (
                await auth(request(app).delete("/api/user/account")).send({
                    password: "newpassword123",
                })
            ).status,
        ).toBe(200);
        expect((await auth(request(app).get("/api/user/me"))).status).toBe(404);
        expect(charlie._id).toBeDefined();
    }, 30_000);

    it("bloqueia alteração de nome de usuário não verificado", async () => {
        const app = createApp();
        const user = await createUser("Pendente", "pendente@test.com", false);
        const response = await request(app)
            .put("/api/user/profile")
            .set("Authorization", `Bearer ${token(user)}`)
            .send({ name: "Outro Nome", email: "pendente@test.com" });
        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe("EMAIL_NOT_VERIFIED");
    });
});
