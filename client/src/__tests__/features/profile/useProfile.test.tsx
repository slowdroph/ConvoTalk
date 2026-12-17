import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { AuthContext, type AuthContextType } from "../../../contexts/AuthContext";
import {
    useProfile,
    useProfileGallery,
} from "../../../features/profile/hooks/useProfile";
import { useProfilePosts } from "../../../features/profile/hooks/useProfilePosts";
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

vi.mock("../../../hooks/useSocket", () => ({
    useSocket: () => ({
        socket: null,
        connected: false,
        onlineUsers: [],
    }),
}));

const getPublicProfileMock = vi.mocked(getPublicProfile);
const getProfileStatsMock = vi.mocked(getProfileStats);
const getProfilePostsMock = vi.mocked(getProfilePosts);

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

const profile = {
    _id: "u1",
    name: "Ana",
    publicId: "ANA1",
    avatar: "",
    status: "",
} as PublicProfile;

const stats: ProfileStats = {
    postCount: 3,
    totalLikes: 5,
    photoCount: 2,
    authoredCount: 1,
};

const post = {
    _id: "post-1",
    author: {
        _id: "u1",
        name: "Ana",
        publicId: "ANA1",
        avatar: "",
        status: "",
    },
    content: "Publicação",
    image: null,
    likeCount: 0,
    commentCount: 0,
    likedByMe: false,
    savedByMe: false,
    edited: false,
    createdAt: "2026-01-01T10:00:00.000Z",
} as Post;

describe("hooks de perfil", () => {
    beforeEach(() => {
        getPublicProfileMock.mockReset();
        getProfileStatsMock.mockReset();
        getProfilePostsMock.mockReset();
    });

    it("renderiza perfil, estatísticas e galeria do cache e preserva em falha de revalidação", async () => {
        setCacheEntry("me", "profile:u1", profile);
        setCacheEntry("me", "profile-stats:u1", stats);
        setCacheEntry("me", "profile-gallery:u1", [post]);
        getPublicProfileMock.mockRejectedValue(new Error("offline"));
        getProfileStatsMock.mockRejectedValue(new Error("offline"));
        getProfilePostsMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(
            () => ({
                profile: useProfile("u1"),
                gallery: useProfileGallery("u1"),
            }),
            { wrapper },
        );

        expect(result.current.profile.profile?.name).toBe("Ana");
        expect(result.current.profile.loading).toBe(false);
        expect(result.current.profile.stats).toEqual(stats);
        expect(result.current.profile.statsLoading).toBe(false);
        expect(result.current.gallery.images).toHaveLength(1);
        expect(result.current.gallery.loading).toBe(false);

        await waitFor(() =>
            expect(getProfilePostsMock).toHaveBeenCalledTimes(1),
        );
        expect(result.current.profile.profile?.name).toBe("Ana");
        expect(result.current.profile.error).toBeNull();
        expect(result.current.gallery.images).toHaveLength(1);
        expect(result.current.gallery.error).toBeNull();
    });

    it("não reaproveita cache de outra conta", async () => {
        setCacheEntry("outra-conta", "profile:u1", profile);
        let rejectRequest!: (error: Error) => void;
        getPublicProfileMock.mockImplementation(
            () =>
                new Promise((_, reject) => {
                    rejectRequest = reject;
                }),
        );
        getProfileStatsMock.mockResolvedValue(stats);

        const { result } = renderHook(() => useProfile("u1"), { wrapper });

        expect(result.current.profile).toBeNull();
        expect(result.current.loading).toBe(true);

        await act(async () => {
            rejectRequest(new Error("falhou"));
        });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.profile).toBeNull();
        expect(result.current.error).toBeTruthy();
    });

    it("expõe erro e recupera a galeria ao tentar novamente", async () => {
        getProfilePostsMock
            .mockRejectedValueOnce(new Error("falhou"))
            .mockResolvedValueOnce({ posts: [post], nextCursor: null });

        const { result } = renderHook(() => useProfileGallery("u1"), {
            wrapper,
        });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.images).toEqual([]);
        expect(result.current.error).toBeTruthy();

        act(() => {
            result.current.retry();
        });

        await waitFor(() => expect(result.current.images).toHaveLength(1));
        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(false);
    });

    it("mantém publicações em cache quando a revalidação falha", async () => {
        setCacheEntry("me", "profile-posts:u1:wall", {
            posts: [post],
            nextCursor: null,
            hasMore: false,
        });
        getProfilePostsMock.mockRejectedValue(new Error("offline"));

        const { result } = renderHook(() => useProfilePosts("u1"), {
            wrapper,
        });

        expect(result.current.posts).toHaveLength(1);
        expect(result.current.loading).toBe(false);

        await waitFor(() => expect(getProfilePostsMock).toHaveBeenCalled());
        expect(result.current.posts).toHaveLength(1);
        expect(result.current.error).toBeNull();
        expect(
            getCacheEntry<{ posts: Post[] }>("me", "profile-posts:u1:wall")
                ?.data.posts,
        ).toHaveLength(1);
    });

    it("mostra erro de publicações quando não há cache", async () => {
        getProfilePostsMock.mockRejectedValue(new Error("falhou"));

        const { result } = renderHook(() => useProfilePosts("u1"), {
            wrapper,
        });
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.posts).toEqual([]);
        expect(result.current.error).toBeTruthy();
    });
});
