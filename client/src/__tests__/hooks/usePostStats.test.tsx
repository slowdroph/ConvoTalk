import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePostStats } from "../../features/feed/hooks/usePostStats";
import i18n from "../../i18n";
import type { PostStats } from "../../types";

const { getPostStatsMock } = vi.hoisted(() => ({
    getPostStatsMock: vi.fn(),
}));

vi.mock("../../features/feed/services/feedApi", () => ({
    getPostStats: getPostStatsMock,
}));

const stats: PostStats = { postCount: 3, totalLikes: 10 } as PostStats;

beforeEach(() => {
    vi.clearAllMocks();
});

describe("usePostStats", () => {
    it("carrega dados e atualiza ao focar a janela", async () => {
        getPostStatsMock.mockResolvedValueOnce(stats);
        const { result } = renderHook(() => usePostStats());
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.stats).toEqual(stats);
        expect(result.current.error).toBeNull();

        getPostStatsMock.mockResolvedValueOnce({
            postCount: 4,
            totalLikes: 20,
        });
        act(() => {
            window.dispatchEvent(new Event("focus"));
        });
        await waitFor(() =>
            expect(result.current.stats?.postCount).toBe(4),
        );
        expect(getPostStatsMock).toHaveBeenCalledTimes(2);
    });

    it("ignora resposta antiga e expõe erro", async () => {
        let resolveFirst: ((value: PostStats) => void) | undefined;
        let resolveSecond: ((value: PostStats) => void) | undefined;
        getPostStatsMock
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveFirst = resolve;
                }),
            )
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveSecond = resolve;
                }),
            );

        const { result } = renderHook(() => usePostStats());
        await waitFor(() => expect(getPostStatsMock).toHaveBeenCalledTimes(1));

        act(() => {
            window.dispatchEvent(new Event("focus"));
        });
        await waitFor(() => expect(getPostStatsMock).toHaveBeenCalledTimes(2));

        await act(async () => {
            resolveSecond?.({ postCount: 7, totalLikes: 99 });
        });
        expect(result.current.stats).toEqual({
            postCount: 7,
            totalLikes: 99,
        });

        await act(async () => {
            resolveFirst?.({ postCount: 1, totalLikes: 1 });
        });
        expect(result.current.stats).toEqual({
            postCount: 7,
            totalLikes: 99,
        });

        getPostStatsMock.mockRejectedValueOnce({});
        act(() => {
            window.dispatchEvent(new Event("focus"));
        });
        await waitFor(() =>
            expect(result.current.error).toBe(
                i18n.t("feed:hooks.statsError"),
            ),
        );
        expect(result.current.loading).toBe(false);
    });
});
