import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server as SocketIOServer } from "socket.io";
import { emitForceLogout, emitToUser } from "../utils/socket";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";

vi.mock("../config/logger", () => ({
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const connected: Array<{ userId: string; socketId: string }> = [];

afterEach(() => {
    for (const { userId, socketId } of connected.splice(0)) {
        removeUserSocket(userId, socketId);
    }
});

describe("utils de socket", () => {
    it("emite para todos os sockets do usuário e ignora usuário offline", async () => {
        const emit = vi.fn();
        const io = {
            to: vi.fn(() => ({ emit })),
        } as unknown as SocketIOServer;
        addUserSocket("u1", "s1");
        addUserSocket("u1", "s2");
        connected.push({ userId: "u1", socketId: "s1" });
        connected.push({ userId: "u1", socketId: "s2" });

        await emitToUser(io, "u1", "message:new", { id: "m1" });
        expect(io.to).toHaveBeenCalledTimes(2);
        expect(emit).toHaveBeenCalledWith("message:new", { id: "m1" });

        await expect(
            emitToUser(io, "offline", "message:new", {}),
        ).resolves.toBeUndefined();
        expect(io.to).toHaveBeenCalledTimes(2);
    });

    it("emite logout forçado apenas para sockets/sessões compatíveis", async () => {
        const sockets = new Map<
            string,
            {
                sessionId?: string;
                emit: ReturnType<typeof vi.fn>;
                disconnect: ReturnType<typeof vi.fn>;
            }
        >();
        const matching = {
            sessionId: "session-1",
            emit: vi.fn(),
            disconnect: vi.fn(),
        };
        const otherSession = {
            sessionId: "session-2",
            emit: vi.fn(),
            disconnect: vi.fn(),
        };
        sockets.set("s-match", matching);
        sockets.set("s-other", otherSession);
        addUserSocket("u1", "s-match");
        addUserSocket("u1", "s-other");
        addUserSocket("u1", "s-missing");
        connected.push({ userId: "u1", socketId: "s-match" });
        connected.push({ userId: "u1", socketId: "s-other" });
        connected.push({ userId: "u1", socketId: "s-missing" });

        const io = {
            sockets: { sockets },
        } as unknown as SocketIOServer;

        await emitForceLogout(
            io,
            "u1",
            "remote_logout",
            "session-1",
        );
        expect(matching.emit).toHaveBeenCalledWith("session:force_logout", {
            reason: "remote_logout",
        });
        expect(matching.disconnect).toHaveBeenCalledWith(true);
        expect(otherSession.emit).not.toHaveBeenCalled();

        await emitForceLogout(io, "u1", "all_devices");
        expect(otherSession.emit).toHaveBeenCalledWith(
            "session:force_logout",
            { reason: "all_devices" },
        );
        expect(otherSession.disconnect).toHaveBeenCalledWith(true);

        await expect(
            emitForceLogout(io, "offline", "session_expired"),
        ).resolves.toBeUndefined();
    });
});
