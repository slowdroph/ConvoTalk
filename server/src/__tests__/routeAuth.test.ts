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
import cookieParser from "cookie-parser";
import request from "supertest";
import authRoutes from "../routes/auth";
import { errorHandler } from "../middleware/errorHandler";
import { enqueueEmail } from "../services/emailQueue";
import { sendVerificationEmail } from "../services/email";
import { REFRESH_COOKIE_NAME } from "../services/token";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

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

vi.mock("../config/logger", () => ({
    logger: {
        error: vi.fn(),
        warn: vi.fn(),
        info: vi.fn(),
    },
}));

function createApp() {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/auth", authRoutes);
    app.use(errorHandler);
    return app;
}

const registration = {
    name: "Ana",
    email: "ana@test.com",
    password: "password123",
    acceptedTerms: true,
    gender: "woman",
    birthdate: "1995-05-10",
    country: "BR",
    city: "São Paulo",
    languages: ["pt"],
    languageLevels: { pt: "fluent" },
    language: "pt-BR",
};

beforeAll(async () => {
    await startTestDb();
}, 180_000);

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
    vi.clearAllMocks();
    vi.mocked(sendVerificationEmail).mockResolvedValue(undefined);
});

describe("rotas de autenticação", () => {
    it("registra, verifica email, faz login, renova sessão e encerra", async () => {
        const app = createApp();
        const agent = request.agent(app);

        expect(
            (await request(app).post("/api/auth/register").send({})).status,
        ).toBe(400);

        const register = await agent
            .post("/api/auth/register")
            .send(registration);
        expect(register.status).toBe(201);
        expect(register.body.token).toBeTruthy();
        expect(register.body.user.email).toBe("ana@test.com");
        expect(register.headers["set-cookie"]?.[0]).toContain(
            REFRESH_COOKIE_NAME,
        );
        expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
        const verificationToken = vi.mocked(sendVerificationEmail).mock
            .calls[0][2];
        expect(verificationToken).toBeTruthy();

        const duplicate = await request(app)
            .post("/api/auth/register")
            .send(registration);
        expect(duplicate.status).toBe(201);
        expect(duplicate.body.message).toContain("If the email is valid");

        vi.mocked(sendVerificationEmail).mockRejectedValueOnce(
            new Error("SMTP indisponível"),
        );
        const failedEmail = await request(app)
            .post("/api/auth/register")
            .send({ ...registration, email: "falha@test.com" });
        expect(failedEmail.status).toBe(201);
        expect(failedEmail.body.emailSendingFailed).toBe(true);

        expect(
            (await request(app).get("/api/auth/verify/invalid")).status,
        ).toBe(400);
        const verified = await request(app).get(
            `/api/auth/verify/${verificationToken}`,
        );
        expect(verified.status).toBe(200);

        expect(
            (
                await request(app)
                    .post("/api/auth/login")
                    .send({ email: "invalido", password: "" })
            ).status,
        ).toBe(400);
        expect(
            (
                await request(app)
                    .post("/api/auth/login")
                    .send({ email: "ana@test.com", password: "errada123" })
            ).status,
        ).toBe(401);

        const login = await agent
            .post("/api/auth/login")
            .set("User-Agent", "Mozilla/5.0 Chrome/120")
            .send({ email: "ana@test.com", password: "password123" });
        expect(login.status).toBe(200);
        expect(login.body.token).toBeTruthy();
        expect(login.body.user.verified).toBe(true);

        expect((await request(app).post("/api/auth/refresh")).status).toBe(401);
        const refreshed = await agent.post("/api/auth/refresh");
        expect(refreshed.status).toBe(200);
        expect(refreshed.body.token).toBeTruthy();

        const logout = await agent.post("/api/auth/logout");
        expect(logout.status).toBe(200);
        expect((await request(app).post("/api/auth/logout")).status).toBe(200);
    }, 20_000);

    it("reenvia verificação e redefine senha", async () => {
        const app = createApp();
        await request(app).post("/api/auth/register").send(registration);

        expect(
            (
                await request(app)
                    .post("/api/auth/resend-verification")
                    .send({ email: "invalido" })
            ).status,
        ).toBe(400);
        expect(
            (
                await request(app)
                    .post("/api/auth/resend-verification")
                    .send({ email: "ana@test.com" })
            ).status,
        ).toBe(200);

        expect(
            (
                await request(app)
                    .post("/api/auth/forgot-password")
                    .send({ email: "invalido" })
            ).status,
        ).toBe(400);
        expect(
            (
                await request(app)
                    .post("/api/auth/forgot-password")
                    .send({ email: "ana@test.com" })
            ).status,
        ).toBe(200);
        const resetJob = vi
            .mocked(enqueueEmail)
            .mock.calls.map((call) => call[0])
            .find((job) => job.kind === "passwordReset") as
            | { token: string }
            | undefined;
        expect(resetJob?.token).toBeTruthy();

        expect(
            (
                await request(app)
                    .post("/api/auth/reset-password")
                    .send({ token: "x", password: "curta" })
            ).status,
        ).toBe(400);
        expect(
            (
                await request(app)
                    .post("/api/auth/reset-password")
                    .send({ token: "invalido", password: "novaSenha123" })
            ).status,
        ).toBe(400);
        expect(
            (
                await request(app)
                    .post("/api/auth/reset-password")
                    .send({
                        token: resetJob!.token,
                        password: "novaSenha123",
                    })
            ).status,
        ).toBe(200);

        const login = await request(app)
            .post("/api/auth/login")
            .send({ email: "ana@test.com", password: "novaSenha123" });
        expect(login.status).toBe(200);
    }, 20_000);
});
