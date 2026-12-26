import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { AuthContext, type AuthContextType } from "../../../contexts/AuthContext";
import { useFeed } from "../../../features/feed/hooks/useFeed";
import {
    deletePost,
    getFeed,
    likePost,
    savePost,
    unlikePost,
    unsavePost,
    unvotePoll,
    votePoll,
} from "../../../features/feed/services/feedApi";
import { getCacheEntry, setCacheEntry } from "../../../lib/dataCache";
import type { Post, PostPollPayload } from "../../../types";

vi.mock("../../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), put: vi.fn() },
}));

vi.mock("../../../features/feed/services/feedApi", async (importOriginal) => {
    const actual =
        await importOriginal<
            typeof import("../../../features/feed/services/feedApi")
        >();
    return {
        ...actual,
        getFeed: vi.fn(),
        searchPosts: vi.fn(),
        getSavedPosts: vi.fn(),
        likePost: vi.fn(),
        unlikePost: vi.fn(),
        savePost: vi.fn(),
        unsavePost: vi.fn(),
        votePoll: vi.fn(),
        unvotePoll: vi.fn(),
        deletePost: vi.fn(),
    };
});

interface FakeSocket {
    on: ReturnType<typeof vi.fn>;
    off: ReturnType<typeof vi.fn>;
    handlers: Record<string, (...args: unknown[]) => void>;
}

const socketState = vi.hoisted(() => ({
    current: null as unknown as {
        socket: unknown;
        connected: boolean;
    },
}));

vi.mock("../../../hooks/useSocket", () => ({
    useSocket: () => socketState.current,
}));

const getFeedMock = vi.mocked(getFeed);
const likePostMock = vi.mocked(likePost);
const unlikePostMock = vi.mocked(unlikePost);
const savePostMock = vi.mocked(savePost);
const unsavePostMock = vi.mocked(unsavePost);
const votePollMock = vi.mocked(votePoll);
const unvotePollMock = vi.mocked(unvotePoll);
const deletePostMock = vi.mocked(deletePost);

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

function makePost(id: string, overrides: Partial<Post> = {}): Post {
    return {
        _id: id,
        author: {
            _id: "u2",
            name: "Bia",
            publicId: "BIA",
            avatar: "",
            status: "",
        },
        content: `post ${id}`,
        likeCount: 0,
        likedByMe: false,
        savedByMe: false,
        commentCount: 0,
        edited: false,
        createdAt: "2026-01-01T00:00:00.000Z",
        ...overrides,
    };
}

let socket: FakeSocket;

beforeEach(() => {
    vi.clearAllMocks();
    const handlers: Record<string, (...args: unknown[]) => void> = {};
    socket = {
        on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handler;
        }),
        off: vi.fn((event: string) => {
            delete handlers[event];
        }),
        handlers,
    };
    socketState.current = { socket, connected: true };
});

describe("useFeed", () => {
    it("carrega a primeira página e salva no cache da conta", async () => {
        const post = makePost("p1");
        getFeedMock.mockResolvedValue({ posts: [post], nextCursor: null });

        const { result } = renderHook(() => useFeed("all"), { wrapper });
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.posts).toEqual([post]);
        expect(result.current.hasMore).toBe(false);
        expect(result.current.error).toBeNull();
        expect(getFeedMock).toHaveBeenCalledWith({
            limit: 20,
            filter: "all",
            sort: "recent",
        });
        expect(
            getCacheEntry<{ posts: Post[] }>("me", "feed:list:all:recent")
                ?.data.posts,
        ).toEqual([post]);
    });

    it("distingue erro de lista vazia sem cache", async () => {
        getFeedMock.mockRejectedValue(new Error("falhou"));

        const { result } = renderHook(() => useFeed("all"), { wrapper });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.posts).toEqual([]);
        expect(result.current.error).toBe("falhou");
    });

    it("usa o cache imediatamente e preserva os dados se a revalidação falhar", async () => {
        const cached = makePost("cached");
        setCacheEntry("me", "feed:list:all:recent", {
            posts: [cached],
            nextCursor: null,
            hasMore: false,
        });
        getFeedMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => useFeed("all"), { wrapper });

        expect(result.current.loading).toBe(false);
        expect(result.current.posts.map((p) => p._id)).toEqual(["cached"]);

        await waitFor(() => expect(getFeedMock).toHaveBeenCalledTimes(1));
        expect(result.current.posts.map((p) => p._id)).toEqual(["cached"]);
        expect(result.current.error).toBeNull();
    });

    it("carrega mais páginas com cursor before e anexa sem duplicar", async () => {
        getFeedMock
            .mockResolvedValueOnce({
                posts: [makePost("p1")],
                nextCursor: {
                    before: "2026-01-01T00:00:00.000Z",
                    beforeId: "p1",
                },
            })
            .mockResolvedValueOnce({
                posts: [makePost("p2"), makePost("p1")],
                nextCursor: null,
            });

        const { result } = renderHook(() => useFeed("all"), { wrapper });
        await waitFor(() => expect(result.current.posts).toHaveLength(1));

        await act(async () => {
            await result.current.loadMore();
        });

        expect(getFeedMock).toHaveBeenLastCalledWith({
            limit: 20,
            filter: "all",
            sort: "recent",
            beforeId: "p1",
            before: "2026-01-01T00:00:00.000Z",
        });
        expect(result.current.posts.map((p) => p._id).sort()).toEqual([
            "p1",
            "p2",
        ]);
        expect(result.current.hasMore).toBe(false);
    });

    it("mantém posts e expõe erro ao falhar loadMore, permitindo retentar", async () => {
        getFeedMock
            .mockResolvedValueOnce({
                posts: [makePost("p1")],
                nextCursor: { beforeLikes: 10, beforeId: "p1" },
            })
            .mockRejectedValueOnce(new Error("falhou mais"))
            .mockResolvedValueOnce({
                posts: [makePost("p2")],
                nextCursor: null,
            });

        const { result } = renderHook(() => useFeed("popular"), { wrapper });
        await waitFor(() => expect(result.current.posts).toHaveLength(1));

        await act(async () => {
            await result.current.loadMore();
        });
        expect(result.current.error).toBe("falhou mais");
        expect(result.current.posts.map((p) => p._id)).toEqual(["p1"]);
        expect(getFeedMock).toHaveBeenLastCalledWith({
            limit: 20,
            filter: "all",
            sort: "popular",
            beforeId: "p1",
            beforeLikes: 10,
        });

        await act(async () => {
            result.current.retryLoadMore();
        });
        await waitFor(() => expect(result.current.posts).toHaveLength(2));
        expect(result.current.error).toBeNull();
    });

    it("faz like otimista, confirma com a API e reverte em erro", async () => {
        const post = makePost("p1", { likeCount: 1, likedByMe: false });
        getFeedMock.mockResolvedValue({ posts: [post], nextCursor: null });
        likePostMock.mockResolvedValue({ likeCount: 2, liked: true });

        const { result } = renderHook(() => useFeed("all"), { wrapper });
        await waitFor(() => expect(result.current.posts).toHaveLength(1));

        await act(async () => {
            await result.current.toggleLike(result.current.posts[0]);
        });
        expect(result.current.posts[0]).toMatchObject({
            likeCount: 2,
            likedByMe: true,
        });

        unlikePostMock.mockRejectedValue(new Error("falhou"));
        const likedPost = result.current.posts[0];
        await act(async () => {
            await expect(
                result.current.toggleLike(likedPost),
            ).rejects.toThrow("falhou");
        });
        expect(result.current.posts[0]).toMatchObject({
            likeCount: 2,
            likedByMe: true,
        });
    });

    it("faz save e voto em enquete de forma otimista com rollback", async () => {
        const poll: PostPollPayload = {
            options: [
                { _id: "o1", text: "A", voteCount: 1 },
                { _id: "o2", text: "B", voteCount: 0 },
            ],
            totalVotes: 1,
            myVoteOptionId: null,
        };
        const post = makePost("p1", { poll, savedByMe: false });
        getFeedMock.mockResolvedValue({ posts: [post], nextCursor: null });
        savePostMock.mockResolvedValue({ saved: true, postId: "p1" });

        const { result } = renderHook(() => useFeed("all"), { wrapper });
        await waitFor(() => expect(result.current.posts).toHaveLength(1));

        await act(async () => {
            await result.current.toggleSave(result.current.posts[0]);
        });
        expect(result.current.posts[0].savedByMe).toBe(true);
        expect(savePostMock).toHaveBeenCalledWith("p1");

        unsavePostMock.mockRejectedValue(new Error("save falhou"));
        await act(async () => {
            await expect(
                result.current.toggleSave(result.current.posts[0]),
            ).rejects.toThrow("save falhou");
        });
        expect(result.current.posts[0].savedByMe).toBe(true);

        votePollMock.mockResolvedValue({
            postId: "p1",
            poll: {
                options: [
                    { _id: "o1", text: "A", voteCount: 2 },
                    { _id: "o2", text: "B", voteCount: 0 },
                ],
                totalVotes: 2,
                myVoteOptionId: "o1",
            },
        });
        await act(async () => {
            await result.current.votePoll(result.current.posts[0], "o1");
        });
        expect(result.current.posts[0].poll?.myVoteOptionId).toBe("o1");
        expect(votePollMock).toHaveBeenCalledWith("p1", "o1");

        unvotePollMock.mockRejectedValue(new Error("voto falhou"));
        await act(async () => {
            await expect(
                result.current.votePoll(result.current.posts[0], null),
            ).rejects.toThrow("voto falhou");
        });
        expect(result.current.posts[0].poll?.myVoteOptionId).toBe("o1");
    });

    it("remove post só depois da API responder", async () => {
        getFeedMock.mockResolvedValue({
            posts: [makePost("p1"), makePost("p2")],
            nextCursor: null,
        });
        deletePostMock.mockResolvedValue(undefined);

        const { result } = renderHook(() => useFeed("all"), { wrapper });
        await waitFor(() => expect(result.current.posts).toHaveLength(2));

        await act(async () => {
            await result.current.deletePostById("p1");
        });

        expect(deletePostMock).toHaveBeenCalledWith("p1");
        expect(result.current.posts.map((p) => p._id)).toEqual(["p2"]);

        deletePostMock.mockRejectedValue(new Error("negado"));
        await act(async () => {
            await expect(
                result.current.deletePostById("p2"),
            ).rejects.toThrow("negado");
        });
        expect(result.current.posts.map((p) => p._id)).toEqual(["p2"]);
    });

    it("aplica eventos de socket, comentários e novo post ao feed", async () => {
        getFeedMock.mockResolvedValue({
            posts: [makePost("p1", { likeCount: 1, commentCount: 0 })],
            nextCursor: null,
        });

        const { result } = renderHook(() => useFeed("all"), { wrapper });
        await waitFor(() => expect(result.current.posts).toHaveLength(1));

        act(() =>
            socket.handlers["post:new"](makePost("p2", { createdAt: "2026-01-02T00:00:00.000Z" })),
        );
        expect(result.current.posts.map((p) => p._id)).toContain("p2");

        act(() =>
            socket.handlers["post:liked"]({
                postId: "p1",
                likeCount: 5,
                userId: "u2",
                liked: true,
            }),
        );
        expect(result.current.posts.find((p) => p._id === "p1")).toMatchObject(
            { likeCount: 5 },
        );

        act(() =>
            socket.handlers["comment:created"]({
                postId: "p1",
                commentCount: 3,
            }),
        );
        expect(result.current.posts.find((p) => p._id === "p1")?.commentCount).toBe(
            3,
        );

        act(() => result.current.setCommentCount("p2", 2));
        expect(result.current.posts.find((p) => p._id === "p2")?.commentCount).toBe(
            2,
        );

        act(() => socket.handlers["post:deleted"]({ postId: "p1" }));
        expect(result.current.posts.some((p) => p._id === "p1")).toBe(false);

        act(() =>
            result.current.addPost(makePost("p3", { createdAt: "2026-01-03T00:00:00.000Z" })),
        );
        expect(result.current.posts.some((p) => p._id === "p3")).toBe(true);
    });
});
