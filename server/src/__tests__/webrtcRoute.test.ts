import { afterEach, describe, expect, it } from "vitest";
import crypto from "crypto";
import express from "express";
import type { AddressInfo } from "net";
import webrtcRoutes from "../routes/webrtc";
import { signAccessToken } from "../services/token";
import { errorHandler } from "../middleware/errorHandler";

const originalEnv = {
    TURN_URL: process.env.TURN_URL,
    TURN_USERNAME: process.env.TURN_USERNAME,
    TURN_SECRET: process.env.TURN_SECRET,
};

afterEach(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
});

function listen(app: express.Express): Promise<{ port: number; close: () => void }> {
    return new Promise((resolve) => {
        const server = app.listen(0, () => {
            const port = (server.address() as AddressInfo).port;
            resolve({ port, close: () => server.close() });
        });
    });
}

async function getTurn(token?: string) {
    const app = express();
    app.use(express.json());
    app.use("/api/webrtc", webrtcRoutes);
    app.use(errorHandler);
    const { port, close } = await listen(app);
    try {
        const res = await fetch(`http://localhost:${port}/api/webrtc/turn-credentials`, {
            headers: token ? { authorization: `Bearer ${token}` } : {},
        });
        return { status: res.status, json: await res.json() };
    } finally {
        close();
    }
}

describe("webrtc routes", () => {
    const token = signAccessToken("user-1", "session-1");

    it("exige autenticação", async () => {
        const result = await getTurn();
        expect(result.status).toBe(401);
    });

    it("retorna credenciais vazias sem configuração TURN", async () => {
        delete process.env.TURN_URL;
        delete process.env.TURN_USERNAME;
        delete process.env.TURN_SECRET;
        const previous = process.env.TURN_URL;
        if (previous === undefined) {
            process.env.TURN_URL = "";
        }
        const result = await getTurn(token);
        expect(result.status).toBe(200);
        expect(result.json).toEqual({
            urls: [],
            username: "",
            credential: "",
            ttl: 0,
        });
    });

    it("gera credencial HMAC temporária do TURN", async () => {
        process.env.TURN_URL = "turn:turn.test:3478";
        process.env.TURN_USERNAME = "usuario";
        process.env.TURN_SECRET = "segredo-turn";
        const result = await getTurn(token);
        expect(result.status).toBe(200);
        const body = result.json as {
            urls: string[];
            username: string;
            credential: string;
            ttl: number;
        };
        expect(body.urls).toEqual(["turn:turn.test:3478"]);
        expect(body.username.endsWith(":usuario")).toBe(true);
        const ttl = Number(body.username.split(":")[0]);
        expect(body.ttl).toBe(ttl);
        const expected = crypto
            .createHmac("sha1", "segredo-turn")
            .update(body.username)
            .digest("base64");
        expect(body.credential).toBe(expected);
    });
});
