import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Socket } from "socket.io";
import {
    cleanupSocketRateLimits,
    clearTypingForUser,
    clearTypingTimer,
    isIpEventRateLimited,
    isRateLimited,
    isRoomRateLimited,
    isTypingThrottled,
    resetRateLimitsForTests,
    scheduleTypingTimeout,
} from "../socket/rateLimit";

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    resetRateLimitsForTests();
});

afterEach(() => {
    clearTypingForUser("u1");
    clearTypingTimer("u1:room-1");
    vi.clearAllTimers();
    vi.useRealTimers();
    resetRateLimitsForTests();
});

describe("rateLimit de socket", () => {
    it("bloqueia mensagens após 20 tentativas na janela de 10 segundos", () => {
        for (let i = 0; i < 20; i++) {
            expect(isRateLimited("socket-1")).toBe(false);
        }
        expect(isRateLimited("socket-1")).toBe(true);
        expect(isRateLimited("socket-2")).toBe(false);

        vi.advanceTimersByTime(10_001);
        expect(isRateLimited("socket-1")).toBe(false);
    });

    it("limpa os limites do socket desconectado", () => {
        for (let i = 0; i < 20; i++) {
            isRateLimited("socket-1");
        }
        expect(isRateLimited("socket-1")).toBe(true);

        cleanupSocketRateLimits("socket-1", "u1");

        expect(isRateLimited("socket-1")).toBe(false);
    });

    it("aplica limite por sala e socket sem afetar outros sockets", () => {
        for (let i = 0; i < 30; i++) {
            expect(isRoomRateLimited("room-1", "socket-1")).toBe(false);
        }
        expect(isRoomRateLimited("room-1", "socket-1")).toBe(true);
        expect(isRoomRateLimited("room-1", "socket-2")).toBe(false);
        expect(isRoomRateLimited("room-2", "socket-1")).toBe(false);

        vi.advanceTimersByTime(60_001);
        expect(isRoomRateLimited("room-1", "socket-1")).toBe(false);
    });

    it("aplica limite por IP e evento, ignorando eventos sem limite", () => {
        for (let i = 0; i < 30; i++) {
            expect(isIpEventRateLimited("127.0.0.1", "message")).toBe(false);
        }
        expect(isIpEventRateLimited("127.0.0.1", "message")).toBe(true);
        expect(isIpEventRateLimited("127.0.0.2", "message")).toBe(false);
        expect(isIpEventRateLimited("127.0.0.1", "sem-limite")).toBe(false);

        vi.advanceTimersByTime(10_001);
        expect(isIpEventRateLimited("127.0.0.1", "message")).toBe(false);
    });

    it("limita eventos de digitação e libera após a janela", () => {
        expect(isTypingThrottled("u1:room-1")).toBe(false);
        expect(isTypingThrottled("u1:room-1")).toBe(true);

        vi.advanceTimersByTime(501);
        expect(isTypingThrottled("u1:room-1")).toBe(false);
    });

    it("emite typing=false no timeout e não emite após limpar o timer", () => {
        const emit = vi.fn();
        const socket = {
            connected: true,
            to: vi.fn(() => ({ emit })),
        } as unknown as Socket;

        scheduleTypingTimeout(socket, "room-1", "u1", "Ana", "");
        vi.advanceTimersByTime(4000);

        expect(emit).toHaveBeenCalledWith("typing", {
            roomId: "room-1",
            userId: "u1",
            name: "Ana",
            avatar: "",
            isTyping: false,
        });

        emit.mockClear();
        scheduleTypingTimeout(socket, "room-1", "u1", "Ana", "");
        clearTypingTimer("u1:room-1");
        vi.advanceTimersByTime(4000);
        expect(emit).not.toHaveBeenCalled();
    });

    it("não emite typing=false se o socket estiver desconectado", () => {
        const emit = vi.fn();
        const socket = {
            connected: false,
            to: vi.fn(() => ({ emit })),
        } as unknown as Socket;

        scheduleTypingTimeout(socket, "room-1", "u1", "Ana", "");
        vi.advanceTimersByTime(4000);

        expect(emit).not.toHaveBeenCalled();
    });
});
