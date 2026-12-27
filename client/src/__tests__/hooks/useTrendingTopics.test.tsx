import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTrendingTopics } from "../../features/feed/hooks/useTrendingTopics";
import i18n from "../../i18n";
import type { TrendingTopic } from "../../types";

const { getTrendingTopicsMock } = vi.hoisted(() => ({
    getTrendingTopicsMock: vi.fn(),
}));

vi.mock("../../features/feed/services/feedApi", () => ({
    getTrendingTopics: getTrendingTopicsMock,
}));

const topics: TrendingTopic[] = [
    { tag: "react", count: 12 },
    { tag: "node", count: 8 },
] as TrendingTopic[];

beforeEach(() => {
    vi.clearAllMocks();
});

describe("useTrendingTopics", () => {
    it("busca tópicos com limite e atualiza no refresh", async () => {
        getTrendingTopicsMock.mockResolvedValueOnce(topics);
        const { result } = renderHook(() => useTrendingTopics(3));

        expect(result.current.loading).toBe(true);
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(getTrendingTopicsMock).toHaveBeenCalledWith(3);
        expect(result.current.topics).toEqual(topics);
        expect(result.current.error).toBeNull();

        getTrendingTopicsMock.mockResolvedValueOnce([topics[0]]);
        await act(async () => {
            await result.current.refresh();
        });
        expect(result.current.topics).toEqual([topics[0]]);
    });

    it("expõe erro de busca e ignora resposta obsoleta", async () => {
        let resolveFirst: ((value: TrendingTopic[]) => void) | undefined;
        let resolveSecond: ((value: TrendingTopic[]) => void) | undefined;
        getTrendingTopicsMock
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
        const { result } = renderHook(() => useTrendingTopics());

        await act(async () => {
            void result.current.refresh();
        });
        await act(async () => {
            resolveSecond?.(topics);
        });
        expect(result.current.topics).toEqual(topics);

        await act(async () => {
            resolveFirst?.([{ tag: "antigo", count: 1 }] as TrendingTopic[]);
        });
        expect(result.current.topics).toEqual(topics);

        getTrendingTopicsMock.mockRejectedValueOnce({});
        await act(async () => {
            await result.current.refresh();
        });
        expect(result.current.error).toBe(
            i18n.t("feed:hooks.trendingError"),
        );
        expect(result.current.loading).toBe(false);
    });
});
