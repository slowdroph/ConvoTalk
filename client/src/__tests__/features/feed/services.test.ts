import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../../services/api";
import {
    createPost,
    deletePost,
    getFeed,
    getPost,
    getPostStats,
    getSavedPosts,
    getTrendingTopics,
    likePost,
    resolveFeedQuery,
    savePost,
    searchPosts,
    unlikePost,
    unsavePost,
    unvotePoll,
    votePoll,
} from "../../../features/feed/services/feedApi";
import {
    createComment,
    deleteComment,
    getComments,
} from "../../../features/feed/services/commentsApi";

vi.mock("../../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
    },
}));

const apiGet = vi.mocked(api.get);
const apiPost = vi.mocked(api.post);
const apiDelete = vi.mocked(api.delete);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("feedApi", () => {
    it("resolve filtros de feed para filtro e ordenação da API", () => {
        expect(resolveFeedQuery("all")).toEqual({
            filter: "all",
            sort: "recent",
        });
        expect(resolveFeedQuery("popular")).toEqual({
            filter: "all",
            sort: "popular",
        });
        expect(resolveFeedQuery("media")).toEqual({
            filter: "media",
            sort: "recent",
        });
        expect(resolveFeedQuery("mine")).toEqual({
            filter: "mine",
            sort: "recent",
        });
        expect(resolveFeedQuery("saved")).toEqual({
            filter: "all",
            sort: "recent",
        });
    });

    it("consulta feed, busca, salvos, post individual e estatísticas", async () => {
        const feed = { posts: [], nextCursor: null };
        apiGet.mockResolvedValue({ data: feed });
        await expect(getFeed({ limit: 20, filter: "all" })).resolves.toBe(
            feed,
        );
        expect(apiGet).toHaveBeenLastCalledWith("/posts", {
            params: { limit: 20, filter: "all" },
        });

        await searchPosts({ q: "chat", limit: 20 });
        expect(apiGet).toHaveBeenLastCalledWith("/posts/search", {
            params: { q: "chat", limit: 20 },
        });

        await getSavedPosts({ limit: 20, before: "cursor" });
        expect(apiGet).toHaveBeenLastCalledWith("/posts/saved", {
            params: { limit: 20, before: "cursor" },
        });

        apiGet.mockResolvedValueOnce({ data: { _id: "p1" } });
        await expect(getPost("p1")).resolves.toEqual({ _id: "p1" });
        expect(apiGet).toHaveBeenLastCalledWith("/posts/p1");

        apiGet.mockResolvedValueOnce({
            data: { postCount: 2, totalLikes: 5 },
        });
        await expect(getPostStats()).resolves.toEqual({
            postCount: 2,
            totalLikes: 5,
        });
        expect(apiGet).toHaveBeenLastCalledWith("/posts/stats/me");

        apiGet.mockResolvedValueOnce({ data: [{ tag: "chat", count: 3 }] });
        await expect(getTrendingTopics(3)).resolves.toEqual([
            { tag: "chat", count: 3 },
        ]);
        expect(apiGet).toHaveBeenLastCalledWith("/posts/trending", {
            params: { limit: 3 },
        });
    });

    it("envia todos os campos de criação de post em FormData", async () => {
        const image = new File(["img"], "foto.png", { type: "image/png" });
        apiPost.mockResolvedValue({ data: { _id: "p1" } });

        await createPost({
            content: "Meu post",
            image,
            clientPostId: "client-1",
            profileId: "profile-1",
            poll: { options: ["A", "B"] },
        });

        expect(apiPost).toHaveBeenCalledWith("/posts", expect.any(FormData));
        const sent = apiPost.mock.calls[0][1] as FormData;
        expect(sent.get("content")).toBe("Meu post");
        expect(sent.get("clientPostId")).toBe("client-1");
        expect(sent.get("profileId")).toBe("profile-1");
        expect(sent.get("poll")).toBe(JSON.stringify({ options: ["A", "B"] }));
        expect(sent.get("image")).toBe(image);
    });

    it("omite campos opcionais de createPost quando ausentes", async () => {
        apiPost.mockResolvedValue({ data: { _id: "p2" } });

        await createPost({ content: "Simples" });

        const sent = apiPost.mock.calls[0][1] as FormData;
        expect(sent.get("content")).toBe("Simples");
        expect(sent.has("clientPostId")).toBe(false);
        expect(sent.has("profileId")).toBe(false);
        expect(sent.has("poll")).toBe(false);
        expect(sent.has("image")).toBe(false);
    });

    it("envia ações de post para os endpoints e métodos corretos", async () => {
        apiPost.mockResolvedValue({ data: {} });
        apiDelete.mockResolvedValue({ data: {} });

        await deletePost("p1");
        expect(apiDelete).toHaveBeenCalledWith("/posts/p1");

        await likePost("p1");
        expect(apiPost).toHaveBeenCalledWith("/posts/p1/like");

        await unlikePost("p1");
        expect(apiDelete).toHaveBeenCalledWith("/posts/p1/like");

        await savePost("p1");
        expect(apiPost).toHaveBeenCalledWith("/posts/p1/save");

        await unsavePost("p1");
        expect(apiDelete).toHaveBeenCalledWith("/posts/p1/save");

        await votePoll("p1", "option-1");
        expect(apiPost).toHaveBeenCalledWith("/posts/p1/vote", {
            optionId: "option-1",
        });

        await unvotePoll("p1");
        expect(apiDelete).toHaveBeenCalledWith("/posts/p1/vote");
    });

    it("encaminha comentários para os endpoints corretos", async () => {
        apiGet.mockResolvedValue({ data: { comments: [], nextCursor: null } });
        apiPost.mockResolvedValue({
            data: { comment: { _id: "c1" }, commentCount: 1 },
        });
        apiDelete.mockResolvedValue({
            data: { commentId: "c1", commentCount: 0 },
        });

        await getComments("p1", { limit: 10, beforeId: "c2" });
        expect(apiGet).toHaveBeenCalledWith("/posts/p1/comments", {
            params: { limit: 10, beforeId: "c2" },
        });

        await createComment("p1", {
            content: "olá",
            clientCommentId: "client-c1",
        });
        expect(apiPost).toHaveBeenCalledWith("/posts/p1/comments", {
            content: "olá",
            clientCommentId: "client-c1",
        });

        await deleteComment("p1", "c1");
        expect(apiDelete).toHaveBeenCalledWith("/posts/p1/comments/c1");
    });
});
