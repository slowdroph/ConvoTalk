import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePublicGroups } from "../../../features/groups/hooks/usePublicGroups";
import { getPublicGroups } from "../../../features/groups/services/groupsApi";
import { emptyGroupFilters, type GroupFilterState } from "../../../features/groups/utils";
import { getCacheEntry, setCacheEntry } from "../../../lib/dataCache";
import type { PublicGroup, PublicGroupsPage } from "../../../types";

vi.mock("../../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), put: vi.fn() },
}));

vi.mock("../../../features/groups/services/groupsApi", () => ({
    getPublicGroups: vi.fn(),
}));

const getPublicGroupsMock = vi.mocked(getPublicGroups);

function makeGroup(id: string): PublicGroup {
    return {
        _id: id,
        name: `Grupo ${id}`,
        description: "",
        avatar: "",
        participantCount: 2,
        lastMessageAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        interests: ["ai"],
    };
}

function page(
    groups: PublicGroup[],
    pageNumber: number,
    hasMore: boolean,
): PublicGroupsPage {
    return {
        mode: "suggested",
        page: pageNumber,
        hasMore,
        groups,
    };
}

const baseFilters = emptyGroupFilters();

beforeEach(() => {
    getPublicGroupsMock.mockReset();
});

describe("usePublicGroups", () => {
    it("carrega a primeira página, aplica filtros e grava no cache", async () => {
        const filters: GroupFilterState = {
            ...baseFilters,
            q: "filmes",
            interests: ["ai"],
            activeWithin: "7d",
            sort: "popular",
        };
        getPublicGroupsMock.mockResolvedValue(page([makeGroup("g1")], 1, true));

        const { result } = renderHook(() => usePublicGroups(filters));
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.groups.map((g) => g._id)).toEqual(["g1"]);
        expect(result.current.mode).toBe("suggested");
        expect(result.current.page).toBe(1);
        expect(result.current.hasMore).toBe(true);
        expect(result.current.error).toBeNull();
        expect(getPublicGroupsMock).toHaveBeenCalledWith(
            expect.objectContaining({
                q: "filmes",
                interests: "ai",
                activeWithin: "7d",
                sort: "popular",
                page: 1,
            }),
            expect.any(AbortSignal),
        );
        const cacheKey = `groups:${JSON.stringify(
            getPublicGroupsMock.mock.calls[0][0],
        )}`;
        expect(
            getCacheEntry<{ groups: PublicGroup[] }>("anonymous", cacheKey)
                ?.data.groups,
        ).toHaveLength(1);
    });

    it("usa cache imediatamente e mantém dados quando a revalidação falha", async () => {
        const cacheKey = `groups:${JSON.stringify({
            sort: "active",
            page: 1,
            limit: 12,
        })}`;
        setCacheEntry("anonymous", cacheKey, {
            groups: [makeGroup("cached")],
            mode: "suggested",
            page: 1,
            hasMore: false,
        });
        getPublicGroupsMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => usePublicGroups(baseFilters));

        expect(result.current.loading).toBe(false);
        expect(result.current.groups.map((g) => g._id)).toEqual(["cached"]);

        await waitFor(() => expect(getPublicGroupsMock).toHaveBeenCalled());
        expect(result.current.error).toBeNull();
        expect(result.current.groups.map((g) => g._id)).toEqual(["cached"]);
    });

    it("distingue erro de lista vazia e recupera com retry", async () => {
        getPublicGroupsMock.mockRejectedValueOnce(new Error("falhou"));
        getPublicGroupsMock.mockResolvedValueOnce(page([makeGroup("g1")], 1, false));

        const { result } = renderHook(() => usePublicGroups(baseFilters));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.groups).toEqual([]);
        expect(result.current.error).toBe("falhou");
        expect(result.current.hasMore).toBe(false);

        act(() => result.current.retry());
        await waitFor(() => expect(result.current.groups).toHaveLength(1));
        expect(result.current.error).toBeNull();
    });

    it("ignora erros de cancelamento sem expor falha", async () => {
        getPublicGroupsMock.mockRejectedValue({ code: "ERR_CANCELED" });

        const { result } = renderHook(() => usePublicGroups(baseFilters));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBeNull();
        expect(result.current.groups).toEqual([]);
    });

    it("carrega mais páginas, mescla sem duplicar e atualiza hasMore", async () => {
        getPublicGroupsMock
            .mockResolvedValueOnce(page([makeGroup("g1")], 1, true))
            .mockResolvedValueOnce(page([makeGroup("g2"), makeGroup("g1")], 2, false));

        const { result } = renderHook(() => usePublicGroups(baseFilters));
        await waitFor(() => expect(result.current.groups).toHaveLength(1));

        await act(async () => {
            result.current.loadMore();
        });

        await waitFor(() => expect(result.current.page).toBe(2));
        expect(result.current.groups.map((g) => g._id)).toEqual(["g1", "g2"]);
        expect(result.current.hasMore).toBe(false);
        expect(getPublicGroupsMock).toHaveBeenLastCalledWith(
            expect.objectContaining({ page: 2 }),
            expect.any(AbortSignal),
        );
    });

    it("expõe erro ao falhar paginação e mantém grupos existentes", async () => {
        getPublicGroupsMock
            .mockResolvedValueOnce(page([makeGroup("g1")], 1, true))
            .mockRejectedValueOnce(new Error("mais falhou"))
            .mockResolvedValueOnce(page([makeGroup("g2")], 2, false));

        const { result } = renderHook(() => usePublicGroups(baseFilters));
        await waitFor(() => expect(result.current.groups).toHaveLength(1));

        await act(async () => {
            result.current.loadMore();
        });
        await waitFor(() => expect(result.current.error).toBe("mais falhou"));
        expect(result.current.groups.map((g) => g._id)).toEqual(["g1"]);

        await act(async () => {
            result.current.retryLoadMore();
        });
        await waitFor(() => expect(result.current.groups).toHaveLength(2));
        expect(result.current.error).toBeNull();
    });

    it("descarta resposta antiga quando os filtros mudam durante a requisição", async () => {
        let resolveFirst!: (value: PublicGroupsPage) => void;
        let resolveSecond!: (value: PublicGroupsPage) => void;
        getPublicGroupsMock
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        resolveFirst = resolve;
                    }),
            )
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        resolveSecond = resolve;
                    }),
            );

        const { result, rerender } = renderHook(
            ({ filters }: { filters: GroupFilterState }) =>
                usePublicGroups(filters),
            { initialProps: { filters: baseFilters } },
        );

        rerender({ filters: { ...baseFilters, q: "novo" } });
        await waitFor(() => expect(getPublicGroupsMock).toHaveBeenCalledTimes(2));

        await act(async () => {
            resolveSecond(page([makeGroup("novo")], 1, false));
        });
        await waitFor(() =>
            expect(result.current.groups.map((g) => g._id)).toEqual(["novo"]),
        );

        await act(async () => {
            resolveFirst(page([makeGroup("antigo")], 1, false));
        });
        expect(result.current.groups.map((g) => g._id)).toEqual(["novo"]);
    });

    it("aborta a requisição ao desmontar", async () => {
        let signalUsed: AbortSignal | undefined;
        getPublicGroupsMock.mockImplementation((_params, signal) => {
            signalUsed = signal;
            return new Promise<PublicGroupsPage>(() => {});
        });

        const { unmount } = renderHook(() => usePublicGroups(baseFilters));
        await waitFor(() => expect(signalUsed).toBeDefined());
        expect(signalUsed!.aborted).toBe(false);

        unmount();
        expect(signalUsed!.aborted).toBe(true);
    });
});
