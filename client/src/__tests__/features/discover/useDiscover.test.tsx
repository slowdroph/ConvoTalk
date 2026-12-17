import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { AuthContext, type AuthContextType } from "../../../contexts/AuthContext";
import { useDiscover } from "../../../features/discover/hooks/useDiscover";
import {
    emptyDiscoverFilters,
    toDiscoverQuery,
    type DiscoverFilterState,
} from "../../../features/discover/utils";
import { getDiscoverUsers } from "../../../features/discover/services/discoverApi";
import { setCacheEntry } from "../../../lib/dataCache";
import type { DiscoverUser } from "../../../types";

vi.mock("../../../features/discover/services/discoverApi", () => ({
    getDiscoverUsers: vi.fn(),
}));

const getDiscoverUsersMock = vi.mocked(getDiscoverUsers);

const authValue: AuthContextType = {
    user: {
        _id: "me",
        name: "Eu",
        email: "me@example.com",
        publicId: "ME1",
        verified: true,
    },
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

function makeUser(id: string, name: string): DiscoverUser {
    return {
        _id: id,
        name,
        publicId: id.toUpperCase(),
        avatar: "",
        status: "",
        country: "BR",
        city: "São Paulo",
        bio: "",
        interests: [],
        languages: [],
        languageLevels: {},
        lastSeen: null,
        createdAt: "2026-01-01T00:00:00.000Z",
    };
}

function cacheKey(filters: DiscoverFilterState): string {
    return `discover:${JSON.stringify(toDiscoverQuery(filters, 1))}`;
}

describe("useDiscover", () => {
    beforeEach(() => {
        getDiscoverUsersMock.mockReset();
    });

    it("mantém resultados em cache quando a revalidação falha e não marca erro", async () => {
        const filters = emptyDiscoverFilters();
        setCacheEntry("me", cacheKey(filters), {
            users: [makeUser("u1", "Ana")],
            mode: "suggested",
            page: 1,
            hasMore: true,
        });
        getDiscoverUsersMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => useDiscover(filters), { wrapper });

        expect(result.current.loading).toBe(false);
        expect(result.current.users.map((user) => user.name)).toEqual(["Ana"]);

        await waitFor(() => expect(getDiscoverUsersMock).toHaveBeenCalled());
        expect(result.current.error).toBeNull();
        expect(result.current.users.map((user) => user.name)).toEqual(["Ana"]);
    });

    it("mostra erro apenas quando não há cache", async () => {
        getDiscoverUsersMock.mockRejectedValue(new Error("falhou"));

        const { result } = renderHook(
            () => useDiscover(emptyDiscoverFilters()),
            { wrapper },
        );

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.users).toEqual([]);
        expect(result.current.error).toBeTruthy();
    });

    it("zera resultados antigos ao mudar o filtro para uma visão sem cache", async () => {
        const base = emptyDiscoverFilters();
        setCacheEntry("me", cacheKey(base), {
            users: [makeUser("u1", "Ana")],
            mode: "suggested",
            page: 1,
            hasMore: false,
        });
        let resolveRequest!: (value: {
            users: DiscoverUser[];
            mode: "results";
            page: number;
            hasMore: boolean;
        }) => void;
        getDiscoverUsersMock
            .mockResolvedValueOnce({
                users: [makeUser("u1", "Ana")],
                mode: "suggested",
                page: 1,
                hasMore: false,
            })
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        resolveRequest = resolve;
                    }),
            );

        const { result, rerender } = renderHook(
            ({ filters }: { filters: DiscoverFilterState }) =>
                useDiscover(filters),
            { initialProps: { filters: base }, wrapper },
        );
        expect(result.current.users).toHaveLength(1);
        await waitFor(() =>
            expect(getDiscoverUsersMock).toHaveBeenCalledTimes(1),
        );

        rerender({ filters: { ...base, q: "bia" } });

        await waitFor(() => expect(result.current.loading).toBe(true));
        expect(result.current.users).toEqual([]);

        await act(async () => {
            resolveRequest({
                users: [makeUser("u2", "Bia")],
                mode: "results",
                page: 1,
                hasMore: false,
            });
        });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.users.map((user) => user.name)).toEqual(["Bia"]);
        expect(result.current.mode).toBe("results");
    });
});
