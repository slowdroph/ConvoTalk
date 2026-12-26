import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSessions } from "../../hooks/useSessions";
import {
    deleteAllSessions,
    deleteSession,
    getSessions,
} from "../../services/api";
import type { Session } from "../../types";

vi.mock("../../services/api", () => ({
    getSessions: vi.fn(),
    deleteSession: vi.fn(),
    deleteAllSessions: vi.fn(),
}));

const getSessionsMock = vi.mocked(getSessions);
const deleteSessionMock = vi.mocked(deleteSession);
const deleteAllSessionsMock = vi.mocked(deleteAllSessions);

const current: Session = {
    _id: "s1",
    deviceType: "desktop",
    deviceLabel: "Chrome",
    ip: "127.0.0.1",
    lastActiveAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    current: true,
};
const other: Session = {
    _id: "s2",
    deviceType: "web",
    deviceLabel: "Firefox",
    ip: "127.0.0.2",
    lastActiveAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    current: false,
};

beforeEach(() => {
    vi.clearAllMocks();
});

describe("useSessions", () => {
    it("carrega sessões e permite refetch", async () => {
        getSessionsMock
            .mockResolvedValueOnce([current])
            .mockResolvedValueOnce([current, other]);

        const { result } = renderHook(() => useSessions());
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.sessions).toEqual([current]);
        expect(result.current.error).toBeNull();

        await act(async () => {
            await result.current.refetch();
        });
        expect(result.current.sessions).toEqual([current, other]);
        expect(result.current.loading).toBe(false);
    });

    it("expõe erro ao falhar carga inicial e refetch", async () => {
        getSessionsMock.mockRejectedValueOnce(new Error("offline"));
        getSessionsMock.mockRejectedValueOnce(new Error("offline"));

        const { result } = renderHook(() => useSessions());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBeTruthy();
        expect(result.current.sessions).toEqual([]);

        await act(async () => {
            await result.current.refetch();
        });
        expect(result.current.error).toBeTruthy();
        expect(result.current.loading).toBe(false);
    });

    it("remove uma sessão e atualiza a lista, propagando erro", async () => {
        getSessionsMock.mockResolvedValue([current, other]);
        deleteSessionMock.mockResolvedValue(undefined);

        const { result } = renderHook(() => useSessions());
        await waitFor(() => expect(result.current.sessions).toHaveLength(2));

        await act(async () => {
            await result.current.removeSession("s2");
        });
        expect(deleteSessionMock).toHaveBeenCalledWith("s2");
        expect(result.current.sessions).toEqual([current]);

        deleteSessionMock.mockRejectedValue(new Error("negado"));
        await act(async () => {
            await expect(result.current.removeSession("s1")).rejects.toThrow();
        });
        expect(result.current.error).toBeTruthy();
    });

    it("remove todas as outras sessões mantendo a atual", async () => {
        getSessionsMock.mockResolvedValue([current, other]);
        deleteAllSessionsMock.mockResolvedValue(undefined);

        const { result } = renderHook(() => useSessions());
        await waitFor(() => expect(result.current.sessions).toHaveLength(2));

        await act(async () => {
            await result.current.removeAllOtherSessions();
        });
        expect(deleteAllSessionsMock).toHaveBeenCalledTimes(1);
        expect(result.current.sessions).toEqual([current]);

        deleteAllSessionsMock.mockRejectedValue(new Error("negado"));
        await act(async () => {
            await expect(
                result.current.removeAllOtherSessions(),
            ).rejects.toThrow();
        });
        expect(result.current.error).toBeTruthy();
    });
});
