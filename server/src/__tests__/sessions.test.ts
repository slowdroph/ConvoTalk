import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import User from "../models/User";
import Session from "../models/Session";
import {
    loginUser,
    refreshSession,
} from "../services/auth";
import {
    deleteAllOtherSessions,
    deleteUserSession,
    listUserSessions,
} from "../services/session";
import { NotFoundError, UnauthorizedError } from "../utils/errors";
import { emitForceLogout } from "../utils/socket";
import { getSocketIO } from "../config/io";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

vi.mock("../config/io", () => ({
    getSocketIO: vi.fn(() => ({ id: "fake-io" })),
}));

vi.mock("../utils/socket", () => ({
    emitForceLogout: vi.fn().mockResolvedValue(undefined),
}));

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0) Chrome/120.0";
let counter = 0;

async function createUser() {
    counter += 1;
    return User.create({
        name: `Sessao ${counter}`,
        email: `sessao-${counter}@test.com`,
        publicId: generatePublicId(),
        password: await bcrypt.hash("password123", 4),
        verified: true,
    });
}

beforeAll(async () => {
    await startTestDb();
});

afterAll(async () => {
    await stopTestDb();
});

beforeEach(async () => {
    await clearTestDb();
    vi.clearAllMocks();
    vi.mocked(getSocketIO).mockReturnValue(
        { id: "fake-io" } as unknown as ReturnType<typeof getSocketIO>,
    );
    counter = 0;
});

describe("serviço de sessões", () => {
    it("lista sessões sem expor token e marca a sessão atual", async () => {
        const user = await createUser();
        const first = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} 1`,
            "127.0.0.1",
        );
        const second = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} 2`,
            "127.0.0.1",
        );

        const sessions = await listUserSessions(
            user._id.toString(),
            second.sessionId,
        );

        expect(sessions).toHaveLength(2);
        expect(new Set(sessions.map((s) => s._id))).toEqual(
            new Set([first.sessionId, second.sessionId]),
        );
        expect(sessions.find((s) => s._id === second.sessionId)?.current).toBe(
            true,
        );
        expect(sessions.find((s) => s._id === first.sessionId)?.current).toBe(
            false,
        );
        for (const session of sessions) {
            expect(session).not.toHaveProperty("token");
        }
    });

    it("bloqueia a exclusão da sessão atual", async () => {
        const user = await createUser();
        const login = await loginUser(
            user.email,
            "password123",
            USER_AGENT,
            "127.0.0.1",
        );

        const result = await deleteUserSession(
            user._id.toString(),
            login.sessionId,
            login.sessionId,
        );

        expect(result).toEqual({ blocked: true });
        expect(await Session.findById(login.sessionId).lean()).not.toBeNull();
        expect(emitForceLogout).not.toHaveBeenCalled();
    });

    it("revoga outra sessão, encerra o socket correspondente e impede refresh", async () => {
        const user = await createUser();
        const current = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} current`,
            "127.0.0.1",
        );
        const other = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} other`,
            "127.0.0.1",
        );

        const result = await deleteUserSession(
            user._id.toString(),
            other.sessionId,
            current.sessionId,
        );

        expect(result).toEqual({ blocked: false });
        expect(await Session.findById(other.sessionId).lean()).toBeNull();
        expect(await Session.findById(current.sessionId).lean()).not.toBeNull();
        expect(emitForceLogout).toHaveBeenCalledWith(
            { id: "fake-io" },
            user._id.toString(),
            "remote_logout",
            other.sessionId,
        );

        await expect(refreshSession(other.refreshToken)).rejects.toBeInstanceOf(
            UnauthorizedError,
        );
        await expect(
            refreshSession(current.refreshToken),
        ).resolves.toMatchObject({
            accessToken: expect.any(String),
            refreshToken: expect.any(String),
        });
    });

    it("não permite excluir sessão de outro usuário", async () => {
        const owner = await createUser();
        const intruder = await createUser();
        const ownerLogin = await loginUser(
            owner.email,
            "password123",
            USER_AGENT,
            "127.0.0.1",
        );
        const intruderLogin = await loginUser(
            intruder.email,
            "password123",
            USER_AGENT,
            "127.0.0.1",
        );

        await expect(
            deleteUserSession(
                intruder._id.toString(),
                ownerLogin.sessionId,
                intruderLogin.sessionId,
            ),
        ).rejects.toBeInstanceOf(NotFoundError);

        expect(
            await Session.findById(ownerLogin.sessionId).lean(),
        ).not.toBeNull();
        expect(emitForceLogout).not.toHaveBeenCalled();
    });

    it("encerra todas as outras sessões do usuário sem tocar nas de outro usuário", async () => {
        const user = await createUser();
        const otherUser = await createUser();
        const current = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} current`,
            "127.0.0.1",
        );
        const otherA = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} a`,
            "127.0.0.1",
        );
        const otherB = await loginUser(
            user.email,
            "password123",
            `${USER_AGENT} b`,
            "127.0.0.1",
        );
        const foreign = await loginUser(
            otherUser.email,
            "password123",
            USER_AGENT,
            "127.0.0.1",
        );

        const removed = await deleteAllOtherSessions(
            user._id.toString(),
            current.sessionId,
        );

        expect(new Set(removed)).toEqual(
            new Set([otherA.sessionId, otherB.sessionId]),
        );
        expect(await Session.countDocuments({ userId: user._id })).toBe(1);
        expect(
            await Session.findById(current.sessionId).lean(),
        ).not.toBeNull();
        expect(
            await Session.findById(foreign.sessionId).lean(),
        ).not.toBeNull();
        expect(emitForceLogout).toHaveBeenCalledTimes(2);
        expect(emitForceLogout).toHaveBeenCalledWith(
            { id: "fake-io" },
            user._id.toString(),
            "all_devices",
            otherA.sessionId,
        );
        expect(emitForceLogout).toHaveBeenCalledWith(
            { id: "fake-io" },
            user._id.toString(),
            "all_devices",
            otherB.sessionId,
        );

        await expect(refreshSession(otherA.refreshToken)).rejects.toBeInstanceOf(
            UnauthorizedError,
        );
    });

    it("não emite logout forçado quando não há outras sessões", async () => {
        const user = await createUser();
        const current = await loginUser(
            user.email,
            "password123",
            USER_AGENT,
            "127.0.0.1",
        );

        const removed = await deleteAllOtherSessions(
            user._id.toString(),
            current.sessionId,
        );

        expect(removed).toEqual([]);
        expect(emitForceLogout).not.toHaveBeenCalled();
    });
});
