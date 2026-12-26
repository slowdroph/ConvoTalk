import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextType } from "../../../contexts/AuthContext";
import { usePostComments } from "../../../features/feed/hooks/usePostComments";
import {
    createComment,
    deleteComment,
    getComments,
} from "../../../features/feed/services/commentsApi";
import type { Comment } from "../../../types";

vi.mock("../../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), put: vi.fn() },
}));

vi.mock("../../../features/feed/services/commentsApi", () => ({
    getComments: vi.fn(),
    createComment: vi.fn(),
    deleteComment: vi.fn(),
}));

interface FakeSocket {
    on: ReturnType<typeof vi.fn>;
    off: ReturnType<typeof vi.fn>;
    handlers: Record<string, (...args: unknown[]) => void>;
}

const socketState = vi.hoisted(() => ({
    current: null as unknown as { socket: unknown; connected: boolean },
}));

vi.mock("../../../hooks/useSocket", () => ({
    useSocket: () => socketState.current,
}));

const getCommentsMock = vi.mocked(getComments);
const createCommentMock = vi.mocked(createComment);
const deleteCommentMock = vi.mocked(deleteComment);

const authValue: AuthContextType = {
    user: {
        _id: "me",
        name: "Eu",
        email: "me@example.com",
        publicId: "ME",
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

function makeComment(
    id: string,
    createdAt = "2026-01-01T00:00:00.000Z",
): Comment {
    return {
        _id: id,
        post: "post-1",
        author: {
            _id: "u2",
            name: "Bia",
            publicId: "BIA",
            avatar: "",
            status: "",
            country: "",
        },
        content: `comentário ${id}`,
        createdAt,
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

describe("usePostComments", () => {
    it("não carrega quando desabilitado e carrega comentários quando habilitado", async () => {
        const disabled = renderHook(() => usePostComments("post-1", false), {
            wrapper,
        });
        expect(getCommentsMock).not.toHaveBeenCalled();
        expect(disabled.result.current.loading).toBe(false);

        const comment = makeComment("c1");
        getCommentsMock.mockResolvedValue({
            comments: [comment],
            nextCursor: { before: "2026-01-01T00:00:00.000Z", beforeId: "c1" },
        });
        const { result } = renderHook(() => usePostComments("post-1", true), {
            wrapper,
        });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(getCommentsMock).toHaveBeenCalledWith("post-1", { limit: 20 });
        expect(result.current.comments).toEqual([comment]);
        expect(result.current.hasMore).toBe(true);
    });

    it("carrega mais comentários sem duplicar e expõe erro de paginação", async () => {
        getCommentsMock
            .mockResolvedValueOnce({
                comments: [makeComment("c2", "2026-01-02T00:00:00.000Z")],
                nextCursor: { before: "2026-01-02T00:00:00.000Z", beforeId: "c2" },
            })
            .mockRejectedValueOnce(new Error("falhou mais"))
            .mockResolvedValueOnce({
                comments: [makeComment("c1"), makeComment("c2")],
                nextCursor: null,
            });

        const { result } = renderHook(() => usePostComments("post-1", true), {
            wrapper,
        });
        await waitFor(() => expect(result.current.comments).toHaveLength(1));

        await act(async () => {
            await result.current.loadMore();
        });
        expect(result.current.error).toBe("falhou mais");
        expect(result.current.comments).toHaveLength(1);

        await act(async () => {
            result.current.retryLoadMore();
        });
        await waitFor(() => expect(result.current.hasMore).toBe(false));
        expect(result.current.comments.map((c) => c._id)).toEqual(["c2", "c1"]);
        expect(result.current.error).toBeNull();
    });

    it("adiciona comentário otimista e reconcilia com a resposta", async () => {
        getCommentsMock.mockResolvedValue({ comments: [], nextCursor: null });
        const serverComment = makeComment("c1", "2026-01-03T00:00:00.000Z");
        createCommentMock.mockResolvedValue({
            comment: serverComment,
            commentCount: 1,
        });

        const { result } = renderHook(() => usePostComments("post-1", true), {
            wrapper,
        });
        await waitFor(() => expect(result.current.loading).toBe(false));

        let count = 0;
        await act(async () => {
            count = await result.current.addComment("  novo  ");
        });

        expect(count).toBe(1);
        expect(createCommentMock).toHaveBeenCalledWith("post-1", {
            content: "novo",
            clientCommentId: expect.any(String),
        });
        expect(result.current.comments).toEqual([serverComment]);
    });

    it("remove comentário otimista e restaura em caso de erro", async () => {
        const comment = makeComment("c1");
        getCommentsMock.mockResolvedValue({
            comments: [comment],
            nextCursor: null,
        });
        deleteCommentMock.mockRejectedValue(new Error("negado"));

        const { result } = renderHook(() => usePostComments("post-1", true), {
            wrapper,
        });
        await waitFor(() => expect(result.current.comments).toHaveLength(1));

        await act(async () => {
            await expect(
                result.current.removeComment("c1"),
            ).rejects.toThrow("negado");
        });

        expect(deleteCommentMock).toHaveBeenCalledWith("post-1", "c1");
        expect(result.current.comments).toEqual([comment]);
    });

    it("aplica eventos de comentário da mesma sala e ignora outro post", async () => {
        getCommentsMock.mockResolvedValue({
            comments: [makeComment("c1")],
            nextCursor: null,
        });

        const { result } = renderHook(() => usePostComments("post-1", true), {
            wrapper,
        });
        await waitFor(() => expect(result.current.comments).toHaveLength(1));

        act(() =>
            socket.handlers["comment:created"]({
                postId: "post-2",
                comment: { ...makeComment("other"), post: "post-2" },
                commentCount: 1,
            }),
        );
        expect(result.current.comments.map((c) => c._id)).toEqual(["c1"]);

        act(() =>
            socket.handlers["comment:created"]({
                postId: "post-1",
                comment: makeComment("c2", "2026-01-04T00:00:00.000Z"),
                commentCount: 2,
            }),
        );
        expect(result.current.comments.map((c) => c._id)).toEqual(["c2", "c1"]);

        act(() =>
            socket.handlers["comment:deleted"]({
                postId: "post-1",
                commentId: "c1",
                commentCount: 1,
            }),
        );
        expect(result.current.comments.map((c) => c._id)).toEqual(["c2"]);
    });
});
