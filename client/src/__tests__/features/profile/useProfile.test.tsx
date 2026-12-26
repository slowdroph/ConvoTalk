import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    useProfile,
    useProfileGallery,
} from "../../../features/profile/hooks/useProfile";
import {
    getProfilePosts,
    getProfileStats,
    getPublicProfile,
} from "../../../features/profile/services/profileApi";
import { getCacheEntry, setCacheEntry } from "../../../lib/dataCache";
import type { Post, ProfileStats, PublicProfile } from "../../../types";

vi.mock("../../../features/profile/services/profileApi", () => ({
    getPublicProfile: vi.fn(),
    getProfileStats: vi.fn(),
    getProfilePosts: vi.fn(),
}));

const getPublicProfileMock = vi.mocked(getPublicProfile);
const getProfileStatsMock = vi.mocked(getProfileStats);
const getProfilePostsMock = vi.mocked(getProfilePosts);

const profile: PublicProfile = {
    _id: "u1",
    name: "Ana",
    publicId: "ANA",
    avatar: "",
    status: "",
    country: "BR",
    city: "São Paulo",
    bio: "Bio",
    interests: [],
    languages: ["pt"],
    languageLevels: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    friendship: { status: "none" },
} as PublicProfile;

const stats: ProfileStats = {
    postCount: 2,
    totalLikes: 5,
    photoCount: 1,
    authoredCount: 2,
};

function post(id: string): Post {
    return {
        _id: id,
        author: {
            _id: "u1",
            name: "Ana",
            publicId: "ANA",
            avatar: "",
            status: "",
        },
        content: `post ${id}`,
        image: {
            url: "https://cdn.test/img.png",
            filename: "img.png",
            mimetype: "image/png",
            size: 10,
            publicId: "p1",
        },
        likeCount: 1,
        likedByMe: false,
        commentCount: 0,
        edited: false,
        createdAt: "2026-01-01T00:00:00.000Z",
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    getPublicProfileMock.mockResolvedValue(profile);
    getProfileStatsMock.mockResolvedValue(stats);
    getProfilePostsMock.mockResolvedValue({
        posts: [post("p1")],
        nextCursor: null,
    });
});

describe("useProfile", () => {
    it("carrega perfil e estatísticas e grava no cache", async () => {
        const { result } = renderHook(() => useProfile("u1"));

        await waitFor(() => expect(result.current.profile).toEqual(profile));
        await waitFor(() => expect(result.current.stats).toEqual(stats));
        expect(result.current.loading).toBe(false);
        expect(result.current.statsLoading).toBe(false);
        expect(result.current.error).toBeNull();
        expect(result.current.notFound).toBe(false);
        expect(getCacheEntry("anonymous", "profile:u1")?.data).toEqual(profile);
        expect(getCacheEntry("anonymous", "profile-stats:u1")?.data).toEqual(
            stats,
        );
    });

    it("mantém cache durante revalidação e expõe erro apenas sem cache", async () => {
        setCacheEntry("anonymous", "profile:u1", profile);
        getPublicProfileMock.mockRejectedValue(new Error("offline"));
        getProfileStatsMock.mockRejectedValue(new Error("offline"));

        const first = renderHook(() => useProfile("u1"));
        expect(first.result.current.profile).toEqual(profile);
        await waitFor(() => expect(getPublicProfileMock).toHaveBeenCalled());
        expect(first.result.current.error).toBeNull();
        expect(first.result.current.profile).toEqual(profile);
        first.unmount();

        getPublicProfileMock.mockRejectedValue(new Error("falhou"));
        const second = renderHook(() => useProfile("u2"));
        await waitFor(() =>
            expect(second.result.current.error).toBe("falhou"),
        );
        expect(second.result.current.profile).toBeNull();
    });

    it("marca notFound em 404 e remove o cache", async () => {
        setCacheEntry("anonymous", "profile:u1", profile);
        getPublicProfileMock.mockRejectedValue({
            response: { status: 404 },
        });

        const { result } = renderHook(() => useProfile("u1"));

        await waitFor(() => expect(result.current.notFound).toBe(true));
        expect(result.current.profile).toBeNull();
        expect(getCacheEntry("anonymous", "profile:u1")).toBeUndefined();
    });

    it("recarrega dados e atualiza estatísticas com fallback em erro", async () => {
        const { result } = renderHook(() => useProfile("u1"));
        await waitFor(() => expect(result.current.profile).toEqual(profile));

        const newStats = { ...stats, totalLikes: 9 };
        getProfileStatsMock.mockResolvedValueOnce(newStats);
        await act(async () => {
            await result.current.refreshStats();
        });
        expect(result.current.stats).toEqual(newStats);

        getProfileStatsMock.mockRejectedValueOnce(new Error("falhou"));
        await act(async () => {
            await result.current.refreshStats();
        });
        expect(result.current.stats).toEqual(newStats);
        expect(result.current.statsLoading).toBe(false);

        getPublicProfileMock.mockResolvedValue({ ...profile, bio: "Nova bio" });
        act(() => result.current.reload());
        await waitFor(() =>
            expect(result.current.profile?.bio).toBe("Nova bio"),
        );
    });

    it("retorna estado inativo quando não há userId", () => {
        const { result } = renderHook(() => useProfile(null));

        expect(result.current.profile).toBeNull();
        expect(result.current.stats).toBeNull();
        expect(result.current.loading).toBe(false);
        expect(result.current.notFound).toBe(false);
        expect(getPublicProfileMock).not.toHaveBeenCalled();
    });
});

describe("useProfileGallery", () => {
    it("carrega imagens, usa cache e tenta novamente após erro", async () => {
        const image = post("img1");
        getProfilePostsMock.mockResolvedValueOnce({
            posts: [image],
            nextCursor: null,
        });

        const { result, unmount } = renderHook(() =>
            useProfileGallery("u1"),
        );
        await waitFor(() =>
            expect(result.current.images.map((p) => p._id)).toEqual(["img1"]),
        );
        expect(getProfilePostsMock).toHaveBeenCalledWith("u1", {
            limit: 12,
            media: true,
        });
        expect(getCacheEntry("anonymous", "profile-gallery:u1")?.data).toEqual([
            image,
        ]);
        unmount();

        getProfilePostsMock.mockRejectedValueOnce(new Error("falhou"));
        const failed = renderHook(() => useProfileGallery("u2"));
        await waitFor(() =>
            expect(failed.result.current.error).toBe("falhou"),
        );
        expect(failed.result.current.images).toEqual([]);

        getProfilePostsMock.mockResolvedValueOnce({
            posts: [post("img2")],
            nextCursor: null,
        });
        act(() => failed.result.current.retry());
        await waitFor(() =>
            expect(failed.result.current.images.map((p) => p._id)).toEqual([
                "img2",
            ]),
        );
        expect(failed.result.current.error).toBeNull();
    });
});
