import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { AuthContext, type AuthContextType } from "../../../contexts/AuthContext";
import { useFriends } from "../../../features/friends/hooks/useFriends";
import {
    getCacheEntry,
    setCacheEntry,
} from "../../../lib/dataCache";
import { getFriends } from "../../../services/friends";
import type { FriendPayload } from "../../../types";

vi.mock("../../../services/friends", () => ({
    getFriends: vi.fn(),
}));

const getFriendsMock = vi.mocked(getFriends);

const me = {
    _id: "me",
    name: "Eu",
    email: "me@example.com",
    publicId: "ME1",
    verified: true,
};

const authValue: AuthContextType = {
    user: me,
    token: "token",
    login: vi.fn(),
    register: vi.fn(),
    updateUser: vi.fn(),
    refreshUser: vi.fn(),
    setMessageQuota: vi.fn(),
    logout: vi.fn(),
    loading: false,
};

function wrapper({ children }: { children: ReactNode }) {
    return (
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
    );
}

function makeFriend(id: string, name: string): FriendPayload {
    return {
        user: {
            _id: id,
            name,
            publicId: id.toUpperCase(),
            avatar: "",
            status: "",
        },
        friendship: {
            status: "accepted",
            friendSince: "2026-01-01T00:00:00.000Z",
        },
    };
}

describe("useFriends", () => {
    beforeEach(() => {
        getFriendsMock.mockReset();
    });

    it("usa o cache da conta imediatamente e preserva os dados se a revalidação falhar", async () => {
        setCacheEntry("me", "friends:", {
            friends: [makeFriend("u1", "Ana")],
            nextCursor: null,
        });
        getFriendsMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => useFriends(""), { wrapper });

        expect(result.current.loading).toBe(false);
        expect(result.current.friends.map((friend) => friend.user.name)).toEqual([
            "Ana",
        ]);

        await waitFor(() => expect(getFriendsMock).toHaveBeenCalledTimes(1));
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBeNull();
        expect(result.current.friends.map((friend) => friend.user.name)).toEqual([
            "Ana",
        ]);
        expect(
            getCacheEntry<{ friends: FriendPayload[] }>("me", "friends:")?.data
                .friends,
        ).toHaveLength(1);
    });

    it("distingue erro de lista vazia quando não há cache", async () => {
        getFriendsMock.mockRejectedValue(new Error("falhou"));

        const { result } = renderHook(() => useFriends(""), { wrapper });
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.friends).toEqual([]);
        expect(result.current.error).toBeTruthy();
    });

    it("expõe estado vazio sem erro após resposta vazia bem-sucedida", async () => {
        getFriendsMock.mockResolvedValue({ friends: [], nextCursor: null });

        const { result } = renderHook(() => useFriends(""), { wrapper });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.friends).toEqual([]);
        expect(result.current.error).toBeNull();
    });

    it("limpa a lista antiga ao trocar a busca para uma chave sem cache", async () => {
        let resolveSecond!: (value: {
            friends: FriendPayload[];
            nextCursor: null;
        }) => void;
        getFriendsMock
            .mockResolvedValueOnce({
                friends: [makeFriend("u1", "Ana")],
                nextCursor: null,
            })
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        resolveSecond = resolve;
                    }),
            );

        const { result, rerender } = renderHook(
            ({ search }: { search: string }) => useFriends(search),
            { initialProps: { search: "" }, wrapper },
        );
        await waitFor(() => expect(result.current.friends).toHaveLength(1));

        rerender({ search: "Bia" });

        await waitFor(() => expect(result.current.loading).toBe(true));
        expect(result.current.friends).toEqual([]);

        await act(async () => {
            resolveSecond({
                friends: [makeFriend("u2", "Bia")],
                nextCursor: null,
            });
        });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.friends.map((friend) => friend.user.name)).toEqual([
            "Bia",
        ]);
    });
});
