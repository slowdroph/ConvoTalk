import { describe, expect, it, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import pushRoutes from "../routes/push";
import aiRoutes from "../routes/ai";
import linkPreviewRoutes from "../routes/linkPreview";
import { previewLink } from "../controllers/linkPreviewController";
import auth from "../middleware/auth";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { AiDisabledError } from "../utils/errors";

const assistantMock = vi.hoisted(() => ({
    summarizeRoom: vi.fn(),
    suggestReplies: vi.fn(),
}));
const pushMock = vi.hoisted(() => ({
    getVapidPublicKey: vi.fn(),
    savePushSubscription: vi.fn(),
    removePushSubscription: vi.fn(),
}));
const linkPreviewMock = vi.hoisted(() => ({
    getLinkPreview: vi.fn(),
}));
const ssrfMock = vi.hoisted(() => ({
    isPrivateHostname: vi.fn(),
}));

vi.mock("../services/ai/assistant", () => assistantMock);
vi.mock("../services/pushNotification", () => pushMock);
vi.mock("../services/linkPreview", () => linkPreviewMock);
vi.mock("../utils/ssrf", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../utils/ssrf")>();
    return { ...actual, isPrivateHostname: ssrfMock.isPrivateHostname };
});

const token = signAccessToken("64b7f0f0f0f0f0f0f0f0f0f0", "session-1");

function createApp() {
    const app = express();
    app.use(express.json());
    app.use("/api/push", pushRoutes);
    app.use("/api/ai", aiRoutes);
    app.use("/api/link-preview", linkPreviewRoutes);
    app.post("/raw-preview", auth, previewLink);
    app.use(errorHandler);
    return app;
}

function authRequest(req: request.Test) {
    return req.set("Authorization", `Bearer ${token}`);
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("rotas de push", () => {
    it("retorna chave VAPID, assina e remove inscrições", async () => {
        const app = createApp();
        pushMock.getVapidPublicKey.mockReturnValue("BPublicKey");
        pushMock.savePushSubscription.mockResolvedValue(undefined);
        pushMock.removePushSubscription.mockResolvedValue(undefined);

        expect((await request(app).get("/api/push/vapid-public-key")).status).toBe(
            401,
        );
        const key = await authRequest(
            request(app).get("/api/push/vapid-public-key"),
        );
        expect(key.status).toBe(200);
        expect(key.body).toEqual({ publicKey: "BPublicKey" });

        const invalid = await authRequest(
            request(app).post("/api/push/subscribe"),
        ).send({ endpoint: "invalid" });
        expect(invalid.status).toBe(400);

        const subscribe = await authRequest(
            request(app).post("/api/push/subscribe"),
        ).send({
            endpoint: "https://push.example.com/sub",
            keys: { p256dh: "abc_DEF-1", auth: "auth-key" },
            userAgent: "Chrome",
        });
        expect(subscribe.status).toBe(201);
        expect(pushMock.savePushSubscription).toHaveBeenCalledWith(
            "64b7f0f0f0f0f0f0f0f0f0f0",
            {
                endpoint: "https://push.example.com/sub",
                keys: { p256dh: "abc_DEF-1", auth: "auth-key" },
                userAgent: "Chrome",
            },
        );

        expect(
            (
                await authRequest(
                    request(app).post("/api/push/unsubscribe"),
                ).send({ endpoint: "bad" })
            ).status,
        ).toBe(400);
        const unsubscribe = await authRequest(
            request(app).post("/api/push/unsubscribe"),
        ).send({ endpoint: "https://push.example.com/sub" });
        expect(unsubscribe.status).toBe(200);
        expect(pushMock.removePushSubscription).toHaveBeenCalledWith(
            "64b7f0f0f0f0f0f0f0f0f0f0",
            "https://push.example.com/sub",
        );
    });

    it("oculta erros internos dos serviços de push", async () => {
        const app = createApp();
        pushMock.savePushSubscription.mockRejectedValue(new Error("db down"));
        const subscribe = await authRequest(
            request(app).post("/api/push/subscribe"),
        ).send({
            endpoint: "https://push.example.com/sub",
            keys: { p256dh: "abc", auth: "def" },
        });
        expect(subscribe.status).toBe(500);
        expect(subscribe.body.error.message).toBe(
            "Failed to save push subscription.",
        );
    });
});

describe("rotas de IA", () => {
    const roomId = "64b7f0f0f0f0f0f0f0f0f0f0";

    it("exige auth, valida payload e delega ao assistente", async () => {
        const app = createApp();
        assistantMock.summarizeRoom.mockResolvedValue({ summary: "Resumo" });
        assistantMock.suggestReplies.mockResolvedValue({
            suggestions: ["Oi"],
        });

        expect(
            (await request(app).post(`/api/ai/rooms/${roomId}/summarize`)).status,
        ).toBe(401);
        expect(
            (
                await authRequest(
                    request(app).post("/api/ai/rooms/not-an-id/summarize"),
                ).send({})
            ).status,
        ).toBe(400);

        const summary = await authRequest(
            request(app).post(`/api/ai/rooms/${roomId}/summarize`),
        ).send({ limit: 20, regenerate: true });
        expect(summary.status).toBe(200);
        expect(summary.body).toEqual({ summary: "Resumo" });
        expect(assistantMock.summarizeRoom).toHaveBeenCalledWith(
            roomId,
            "64b7f0f0f0f0f0f0f0f0f0f0",
            { limit: 20, sinceMessageId: undefined, regenerate: true },
        );

        expect(
            (
                await authRequest(
                    request(app).post(
                        `/api/ai/rooms/${roomId}/suggest-replies`,
                    ),
                ).send({ messageId: "bad" })
            ).status,
        ).toBe(400);
        const suggestions = await authRequest(
            request(app).post(`/api/ai/rooms/${roomId}/suggest-replies`),
        ).send({ regenerate: false });
        expect(suggestions.status).toBe(200);
        expect(suggestions.body).toEqual({ suggestions: ["Oi"] });
        expect(assistantMock.suggestReplies).toHaveBeenCalledWith(
            roomId,
            "64b7f0f0f0f0f0f0f0f0f0f0",
            { messageId: undefined, regenerate: false },
        );
    });

    it("propaga erros operacionais e esconde falhas internas", async () => {
        const app = createApp();
        const roomId = "64b7f0f0f0f0f0f0f0f0f0f0";
        assistantMock.summarizeRoom.mockRejectedValueOnce(
            new AiDisabledError(),
        );
        const disabled = await authRequest(
            request(app).post(`/api/ai/rooms/${roomId}/summarize`),
        ).send({});
        expect(disabled.status).toBe(503);
        expect(disabled.body.error.code).toBe("AI_DISABLED");

        assistantMock.suggestReplies.mockRejectedValueOnce(new Error("boom"));
        const failure = await authRequest(
            request(app).post(`/api/ai/rooms/${roomId}/suggest-replies`),
        ).send({});
        expect(failure.status).toBe(500);
        expect(failure.body.error.message).toBe("Failed to suggest replies.");
    });
});

describe("rotas de link preview", () => {
    it("valida URL, bloqueia hosts privados, trata falhas e retorna preview", async () => {
        const app = createApp();
        ssrfMock.isPrivateHostname.mockResolvedValue(false);
        linkPreviewMock.getLinkPreview.mockResolvedValue({
            url: "https://example.com",
            title: "Example",
        });

        expect(
            (
                await request(app)
                    .post("/api/link-preview/preview")
                    .send({ url: "https://example.com" })
            ).status,
        ).toBe(401);
        expect(
            (
                await authRequest(
                    request(app).post("/api/link-preview/preview"),
                ).send({ url: "ftp://example.com" })
            ).status,
        ).toBe(400);

        const rawInvalid = await authRequest(
            request(app).post("/raw-preview"),
        ).send({ url: "http://[" });
        expect(rawInvalid.status).toBe(400);
        expect(rawInvalid.body.error.code).toBe("INVALID_URL");

        ssrfMock.isPrivateHostname.mockResolvedValueOnce(true);
        const blocked = await authRequest(
            request(app).post("/api/link-preview/preview"),
        ).send({ url: "https://internal.test" });
        expect(blocked.status).toBe(400);
        expect(blocked.body.error.code).toBe("BLOCKED_HOST");

        linkPreviewMock.getLinkPreview.mockRejectedValueOnce(
            new Error("network"),
        );
        const unavailable = await authRequest(
            request(app).post("/api/link-preview/preview"),
        ).send({ url: "https://example.com" });
        expect(unavailable.status).toBe(422);
        expect(unavailable.body.error.code).toBe("PREVIEW_UNAVAILABLE");

        const preview = await authRequest(
            request(app).post("/api/link-preview/preview"),
        ).send({ url: "https://example.com" });
        expect(preview.status).toBe(200);
        expect(preview.body.title).toBe("Example");
    });
});
