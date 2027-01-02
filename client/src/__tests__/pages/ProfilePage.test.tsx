import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import ProfilePage from "../../pages/ProfilePage";
import type { PublicProfile } from "../../types";

const { authState, profileState, showToastMock } = vi.hoisted(() => ({
    authState: {
        user: {
            _id: "me",
            name: "Eu",
            email: "me@example.com",
            publicId: "ME",
            avatar: "",
            status: "",
            verified: true,
        },
        updateUser: vi.fn(),
    },
    profileState: {
        profile: null as PublicProfile | null,
        loading: false,
        statsLoading: false,
        error: null as string | null,
        notFound: false,
    },
    showToastMock: vi.fn(),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => authState,
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ onlineUsers: [] }),
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../features/profile/hooks/useProfile", () => ({
    useProfile: () => ({
        profile: profileState.profile,
        stats: { postCount: 0, authoredCount: 0, photoCount: 0 },
        loading: profileState.loading,
        statsLoading: profileState.statsLoading,
        error: profileState.error,
        notFound: profileState.notFound,
        refreshStats: vi.fn(),
        reload: vi.fn(),
    }),
    useProfileGallery: () => ({
        images: [],
        loading: false,
        error: null,
        retry: vi.fn(),
    }),
}));

vi.mock("../../features/profile/hooks/useProfilePosts", () => ({
    useProfilePosts: () => ({
        posts: [],
        loading: false,
        loadingMore: false,
        error: null,
        hasMore: false,
        load: vi.fn(),
        loadMore: vi.fn(),
        addPost: vi.fn(),
        deletePostById: vi.fn(),
        toggleLike: vi.fn(),
        toggleSave: vi.fn(),
        votePoll: vi.fn(),
        setCommentCount: vi.fn(),
    }),
}));

vi.mock("../../features/feed/components/FeedComposer", () => ({
    default: () => <div data-testid="feed-composer" />,
}));

vi.mock("../../features/feed/components/FeedList", () => ({
    default: () => <div data-testid="feed-list" />,
}));

vi.mock("../../features/profile/services/profileApi", () => ({
    blockUser: vi.fn(),
    unblockUser: vi.fn(),
}));

function makeProfile(
    overrides: Partial<PublicProfile> = {},
): PublicProfile {
    return {
        _id: "me",
        name: "Eu",
        publicId: "ME",
        avatar: "",
        status: "",
        country: "BR",
        city: "São Paulo",
        bio: "",
        interests: [],
        languages: [],
        languageLevels: {},
        createdAt: "2026-01-01T00:00:00.000Z",
        friendship: { status: "none" },
        ...overrides,
    } as PublicProfile;
}

function renderProfile(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/profile/:userId" element={<ProfilePage />} />
            </Routes>
        </MemoryRouter>,
    );
}

const originalMatchMedia = Object.getOwnPropertyDescriptor(
    window,
    "matchMedia",
);

function installMatchMedia(isDesktop: boolean) {
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: vi.fn(() => ({
            matches: isDesktop,
            media: "(min-width: 1024px)",
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });
}

afterEach(() => {
    if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
    } else {
        Reflect.deleteProperty(window, "matchMedia");
    }
});

beforeEach(async () => {
    await act(async () => {
        await i18n.changeLanguage("en");
    });
    vi.clearAllMocks();
    authState.user = {
        _id: "me",
        name: "Eu",
        email: "me@example.com",
        publicId: "ME",
        avatar: "",
        status: "",
        verified: true,
    };
    profileState.profile = makeProfile();
    profileState.loading = false;
    profileState.error = null;
    profileState.notFound = false;
});

describe("ProfilePage read-only view", () => {
    it("shows canonical self as read-only with Edit profile, status shortcut, and separate Settings and Activity rows", () => {
        profileState.profile = makeProfile({ status: "Disponível" });
        const { container } = renderProfile("/profile");

        expect(
            screen.getByRole("heading", { level: 1, name: "Eu" }),
        ).toBeInTheDocument();
        expect(document.title).toBe("Eu | ConvoTalk");

        const editLink = screen.getByRole("link", { name: "Edit profile" });
        expect(editLink).toHaveAttribute("href", "/profile/edit");
        expect(
            screen.getAllByRole("link", { name: "Edit profile" }),
        ).toHaveLength(1);

        const statusLink = screen.getByRole("link", {
            name: "Edit status",
        });
        expect(statusLink).toHaveAttribute("href", "/profile/edit#status");

        expect(
            screen.getAllByRole("link", { name: "Settings" }),
        ).toHaveLength(1);
        expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
            "href",
            "/settings",
        );
        expect(
            screen.getAllByRole("link", { name: "Activity" }),
        ).toHaveLength(1);
        expect(screen.getByRole("link", { name: "Activity" })).toHaveAttribute(
            "href",
            "/activity",
        );

        expect(container.querySelector('input[type="file"]')).toBeNull();
        expect(container.querySelector("textarea")).toBeNull();
        expect(
            screen.queryByRole("button", { name: "Edit status" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Edit bio" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Edit profile details" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Edit interests" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Edit languages" }),
        ).not.toBeInTheDocument();
    });

    it("uses Add a status when the status is blank", () => {
        renderProfile("/profile");

        expect(
            screen.getByRole("link", { name: "Add a status" }),
        ).toHaveAttribute("href", "/profile/edit#status");
        expect(
            screen.queryByRole("link", { name: "Edit status" }),
        ).not.toBeInTheDocument();
    });

    it("hides the status shortcut for unverified users but keeps the gated Edit profile entry", () => {
        authState.user.verified = false;
        renderProfile("/profile");

        expect(
            screen.getByRole("link", { name: "Edit profile" }),
        ).toHaveAttribute("href", "/profile/edit");
        expect(
            screen.queryByRole("link", { name: "Add a status" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Edit status" }),
        ).not.toBeInTheDocument();
    });

    it("hides the below-lg Settings and Activity rows on desktop for canonical self", () => {
        installMatchMedia(true);
        renderProfile("/profile");

        expect(
            screen.queryByRole("link", { name: "Settings" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Activity" }),
        ).not.toBeInTheDocument();
    });

    it("keeps own-ID /profile/:userId read-only without edit, status, settings, or activity shortcuts", () => {
        profileState.profile = makeProfile({ status: "Disponível" });
        const { container } = renderProfile("/profile/me");

        expect(
            screen.queryByRole("link", { name: "Edit profile" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Edit status" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Add a status" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Settings" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Activity" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Share profile" }),
        ).toBeInTheDocument();
        expect(container.querySelector('input[type="file"]')).toBeNull();
        expect(container.querySelector("textarea")).toBeNull();
    });

    it("shows public profiles read-only with public actions only", () => {
        authState.user._id = "me";
        profileState.profile = makeProfile({
            _id: "other",
            name: "Outra",
            publicId: "OTHER",
            status: "Oi",
        });
        renderProfile("/profile/other");

        expect(
            screen.queryByRole("link", { name: "Edit profile" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Edit status" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Settings" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Activity" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Chat" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Share profile" }),
        ).not.toBeInTheDocument();
        const profileRegions = screen.getAllByRole("region", {
            name: "Outra's profile",
        });
        expect(profileRegions.length).toBeGreaterThan(0);
        expect(screen.getByText("Oi")).toBeInTheDocument();
    });
});
