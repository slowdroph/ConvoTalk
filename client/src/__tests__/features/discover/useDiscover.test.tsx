import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDiscover } from "../../../features/discover/hooks/useDiscover";
import { getDiscoverUsers } from "../../../features/discover/services/discoverApi";
import {
    emptyDiscoverFilters,
    type DiscoverFilterState,
} from "../../../features/discover/utils";
import { getCacheEntry, setCacheEntry } from "../../../lib/dataCache";
import type { DiscoverPage, DiscoverUser } from "../../../types";

vi.mock("../../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), put: vi.fn() },
}));

vi.mock("../../../features/discover/services/discoverApi", () => ({
    getDiscoverUsers: vi.fn(),
}));

const getDiscoverUsersMock = vi.mocked(getDiscoverUsers);

function makeUser(id: string): DiscoverUser {
    return {
        _id: id,
        name: `Pessoa ${id}`,
        publicId: id.toUpperCase(),
        avatar: "",
        status: "",
        country: "BR",
        city: "São Paulo",
        bio: "",
        interests: [],
        languages: ["pt"],
        languageLevels: {},
        lastSeen: null,
        createdAt: "2026-01-01T00:00:00.000Z",
    };
}

function page(
    users: DiscoverUser[],
    pageNumber: number,
    hasMore: boolean,
): DiscoverPage {
    return {
        mode: "suggested",
        page: pageNumber,
        hasMore,
        users,
    };
}

const baseFilters = emptyDiscoverFilters();

beforeEach(() => {
    getDiscoverUsersMock.mockReset();
});

describe("useDiscover", () => {
    it("carrega a primeira página com filtros e grava no cache", async () => {
        const filters: DiscoverFilterState = {
            ...baseFilters,
            q: "ana",
            country: "BR",
            city: "Lisboa",
            languages: ["pt"],
            interests: ["ai"],
            activeWithin: "7d",
            sort: "name",
        };
        getDiscoverUsersMock.mockResolvedValue(page([makeUser("u1")], 1, true));

        const { result } = renderHook(() => useDiscover(filters));
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.users.map((u) => u._id)).toEqual(["u1"]);
        expect(result.current.hasMore).toBe(true);
        expect(result.current.error).toBeNull();
        expect(getDiscoverUsersMock).toHaveBeenCalledWith(
            expect.objectContaining({
                q: "ana",
                country: "BR",
                city: "Lisboa",
                languages: "pt",
                interests: "ai",
                activeWithin: "7d",
                sort: "name",
                page: 1,
            }),
            expect.any(AbortSignal),
        );
        const cacheKey = `discover:${JSON.stringify(
            getDiscoverUsersMock.mock.calls[0][0],
        )}`;
        expect(
            getCacheEntry<{ users: DiscoverUser[] }>("anonymous", cacheKey)
                ?.data.users,
        ).toHaveLength(1);
    });

    it("usa cache imediatamente e preserva dados se a revalidação falhar", async () => {
        const cacheKey = `discover:${JSON.stringify({
            sort: "active",
            page: 1,
            limit: 12,
        })}`;
        setCacheEntry("anonymous", cacheKey, {
            users: [makeUser("cached")],
            mode: "suggested",
            page: 1,
            hasMore: false,
        });
        getDiscoverUsersMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => useDiscover(baseFilters));

        expect(result.current.loading).toBe(false);
        expect(result.current.users.map((u) => u._id)).toEqual(["cached"]);

        await waitFor(() => expect(getDiscoverUsersMock).toHaveBeenCalled());
        expect(result.current.error).toBeNull();
        expect(result.current.users.map((u) => u._id)).toEqual(["cached"]);
    });

    it("distingue erro de lista vazia e recupera com retry", async () => {
        getDiscoverUsersMock.mockRejectedValueOnce(new Error("falhou"));
        getDiscoverUsersMock.mockResolvedValueOnce(
            page([makeUser("u1")], 1, false),
        );

        const { result } = renderHook(() => useDiscover(baseFilters));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.users).toEqual([]);
        expect(result.current.error).toBe("falhou");

        act(() => result.current.retry());
        await waitFor(() => expect(result.current.users).toHaveLength(1));
        expect(result.current.error).toBeNull();
    });

    it("ignora cancelamento e carrega mais páginas sem duplicar", async () => {
        getDiscoverUsersMock
            .mockRejectedValueOnce({ code: "ERR_CANCELED" })
            .mockResolvedValueOnce(page([makeUser("u1")], 1, true))
            .mockResolvedValueOnce(
                page([makeUser("u2"), makeUser("u1")], 2, false),
            );

        const { result } = renderHook(() => useDiscover(baseFilters));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBeNull();

        act(() => result.current.retry());
        await waitFor(() => expect(result.current.users).toHaveLength(1));

        await act(async () => {
            result.current.loadMore();
        });
        await waitFor(() => expect(result.current.page).toBe(2));
        expect(result.current.users.map((u) => u._id)).toEqual(["u1", "u2"]);
        expect(result.current.hasMore).toBe(false);
    });

    it("expõe erro de paginação preservando itens e permite retentar", async () => {
        getDiscoverUsersMock
            .mockResolvedValueOnce(page([makeUser("u1")], 1, true))
            .mockRejectedValueOnce(new Error("mais falhou"))
            .mockResolvedValueOnce(page([makeUser("u2")], 2, false));

        const { result } = renderHook(() => useDiscover(baseFilters));
        await waitFor(() => expect(result.current.users).toHaveLength(1));

        await act(async () => {
            result.current.loadMore();
        });
        await waitFor(() => expect(result.current.error).toBe("mais falhou"));
        expect(result.current.users.map((u) => u._id)).toEqual(["u1"]);

        await act(async () => {
            result.current.retryLoadMore();
        });
        await waitFor(() => expect(result.current.users).toHaveLength(2));
        expect(result.current.error).toBeNull();
    });

    it("descarta resposta antiga ao trocar filtros e aborta ao desmontar", async () => {
        let resolveFirst!: (value: DiscoverPage) => void;
        let resolveSecond!: (value: DiscoverPage) => void;
        const signals: AbortSignal[] = [];
        getDiscoverUsersMock
            .mockImplementationOnce((_params, signal) => {
                if (signal) signals.push(signal);
                return new Promise((resolve) => {
                    resolveFirst = resolve;
                });
            })
            .mockImplementationOnce((_params, signal) => {
                if (signal) signals.push(signal);
                return new Promise((resolve) => {
                    resolveSecond = resolve;
                });
            });

        const { result, rerender, unmount } = renderHook(
            ({ filters }: { filters: DiscoverFilterState }) =>
                useDiscover(filters),
            { initialProps: { filters: baseFilters } },
        );

        rerender({ filters: { ...baseFilters, q: "novo" } });
        await waitFor(() =>
            expect(getDiscoverUsersMock).toHaveBeenCalledTimes(2),
        );
        expect(signals[0].aborted).toBe(true);

        await act(async () => {
            resolveSecond(page([makeUser("novo")], 1, false));
        });
        await waitFor(() =>
            expect(result.current.users.map((u) => u._id)).toEqual(["novo"]),
        );

        await act(async () => {
            resolveFirst(page([makeUser("antigo")], 1, false));
        });
        expect(result.current.users.map((u) => u._id)).toEqual(["novo"]);

        unmount();
        expect(signals[1].aborted).toBe(true);
    });
});
