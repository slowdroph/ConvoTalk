import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
    MemoryRouter,
    Route,
    Routes,
    useNavigationType,
} from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import ProfileEditPage from "../../pages/ProfileEditPage";
import {
    getProfileStats,
    getPublicProfile,
    removeAvatar,
    updateAbout,
    updateAvatar,
} from "../../features/profile/services/profileApi";
import type { PublicProfile, User } from "../../types";

const { authState, showToastMock } = vi.hoisted(() => ({
    authState: {
        user: {
            _id: "me",
            name: "Eu",
            email: "me@example.com",
            publicId: "ME",
            avatar: "",
            status: "",
            verified: true,
        } as User,
        updateUser: vi.fn(),
    },
    showToastMock: vi.fn(),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => authState,
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../features/profile/services/profileApi", () => ({
    getPublicProfile: vi.fn(),
    getProfileStats: vi.fn(),
    updateAbout: vi.fn(),
    updateAvatar: vi.fn(),
    removeAvatar: vi.fn(),
    blockUser: vi.fn(),
    unblockUser: vi.fn(),
}));

const getPublicProfileMock = vi.mocked(getPublicProfile);
const getProfileStatsMock = vi.mocked(getProfileStats);
const updateAboutMock = vi.mocked(updateAbout);
const updateAvatarMock = vi.mocked(updateAvatar);
const removeAvatarMock = vi.mocked(removeAvatar);

const statistics = {
    postCount: 0,
    authoredCount: 0,
    photoCount: 0,
    totalLikes: 0,
};
const scrollIntoViewMock = vi.fn();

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
        languages: ["pt"],
        languageLevels: { pt: "intermediate" },
        birthdate: null,
        gender: "other",
        createdAt: "2026-01-01T00:00:00.000Z",
        friendship: { status: "none" },
        ...overrides,
    } as PublicProfile;
}

function makeUser(overrides: Partial<User> = {}): User {
    return {
        ...authState.user,
        ...overrides,
    } as User;
}

function NavigationTypeProbe() {
    return <span data-testid="nav-type">{useNavigationType()}</span>;
}

function renderEditor(path = "/profile/edit") {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <NavigationTypeProbe />
            <Routes>
                <Route path="/profile/edit" element={<ProfileEditPage />} />
                <Route path="/profile" element={<div>Profile route</div>} />
                <Route path="/settings/account" element={<div>Account route</div>} />
            </Routes>
        </MemoryRouter>,
    );
}

async function renderLoadedEditor(path = "/profile/edit") {
    const result = renderEditor(path);
    await screen.findByRole("heading", {
        level: 1,
        name: "Edit profile",
    });
    return result;
}

beforeEach(async () => {
    await act(async () => {
        await i18n.changeLanguage("en");
    });
    vi.clearAllMocks();
    scrollIntoViewMock.mockReset();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
        configurable: true,
        value: scrollIntoViewMock,
    });
    authState.user = {
        _id: "me",
        name: "Eu",
        email: "me@example.com",
        publicId: "ME",
        avatar: "",
        status: "",
        verified: true,
    } as User;
    authState.updateUser.mockImplementation((user: User) => {
        authState.user = user;
    });
    getPublicProfileMock.mockResolvedValue(makeProfile());
    getProfileStatsMock.mockResolvedValue(statistics);
    updateAboutMock.mockImplementation(async (input) => {
        const { country, city, ...rest } = input;
        return makeUser({
            ...rest,
            country: country ?? undefined,
            city: city ?? undefined,
        });
    });
    updateAvatarMock.mockResolvedValue(makeUser({ avatar: "https://img/new.png" }));
    removeAvatarMock.mockResolvedValue(makeUser({ avatar: "" }));
});

describe("ProfileEditPage", () => {
    it("renders all editor groups, identity explanation, account link, and replace back link", async () => {
        const { container } = await renderLoadedEditor();

        expect(document.title).toBe("Edit profile | ConvoTalk");
        expect(
            screen.getAllByRole("heading", { level: 1 }),
        ).toHaveLength(1);
        expect(
            screen.getByRole("heading", { level: 1, name: "Edit profile" }),
        ).toBeInTheDocument();

        expect(
            screen.getByRole("heading", { level: 2, name: "Photo" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { level: 2, name: "Status" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { level: 2, name: "About Me" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", {
                level: 2,
                name: "Hobbies & Interests",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { level: 2, name: "Details" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", {
                level: 2,
                name: "Languages I speak",
            }),
        ).toBeInTheDocument();

        for (const name of [
            "Edit status",
            "Edit bio",
            "Edit interests",
            "Edit profile details",
            "Edit languages",
        ]) {
            expect(
                screen.getByRole("button", { name }),
            ).toBeInTheDocument();
        }
        expect(container.querySelector('input[type="file"]')).not.toBeNull();
        expect(container.querySelector('input[type="email"]')).toBeNull();

        expect(
            screen.getByRole("link", { name: "Back to profile" }),
        ).toHaveAttribute("href", "/profile");
        expect(
            screen.getByRole("link", { name: "Go to Account settings" }),
        ).toHaveAttribute("href", "/settings/account");
        expect(screen.getByTestId("nav-type")).toHaveTextContent("POP");

        fireEvent.click(
            screen.getByRole("link", { name: "Back to profile" }),
        );
        expect(screen.getByTestId("nav-type")).toHaveTextContent("REPLACE");
        expect(screen.getByText("Profile route")).toBeInTheDocument();
    });

    it("saves sections independently using the latest profile without clobbering prior fields", async () => {
        getPublicProfileMock.mockResolvedValue(
            makeProfile({ bio: "", status: "" }),
        );
        await renderLoadedEditor();

        updateAboutMock
            .mockResolvedValueOnce(makeUser({ bio: "Nova bio" }))
            .mockResolvedValueOnce(
                makeUser({ bio: "Nova bio", status: "Novo status" }),
            );

        fireEvent.click(screen.getByRole("button", { name: "Edit bio" }));
        const bioInput = screen.getByLabelText("Bio");
        fireEvent.change(bioInput, { target: { value: "Nova bio" } });
        fireEvent.click(screen.getByRole("button", { name: "Save bio" }));

        await waitFor(() =>
            expect(updateAboutMock).toHaveBeenCalledWith(
                expect.objectContaining({ bio: "Nova bio" }),
            ),
        );
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "Edit bio" }),
            ).toHaveFocus(),
        );
        expect(updateAboutMock).toHaveBeenCalledTimes(1);
        expect(authState.updateUser).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Edit status" }));
        const statusInput = screen.getByRole("textbox", { name: "Status" });
        fireEvent.change(statusInput, { target: { value: "Novo status" } });
        fireEvent.click(
            screen.getByRole("button", { name: "Save status" }),
        );

        await waitFor(() => expect(updateAboutMock).toHaveBeenCalledTimes(2));
        expect(updateAboutMock.mock.calls[1][0]).toMatchObject({
            bio: "Nova bio",
            status: "Novo status",
        });
        expect(authState.updateUser).toHaveBeenCalledTimes(2);
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "Edit status" }),
            ).toHaveFocus(),
        );
    });

    it("keeps the draft and shows an inline alert on save failure, then resets on cancel", async () => {
        updateAboutMock.mockRejectedValueOnce(new Error("Falha ao salvar"));
        await renderLoadedEditor();

        fireEvent.click(screen.getByRole("button", { name: "Edit bio" }));
        const bioInput = screen.getByLabelText("Bio");
        fireEvent.change(bioInput, { target: { value: "Rascunho" } });
        fireEvent.click(screen.getByRole("button", { name: "Save bio" }));

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("Falha ao salvar");
        expect(screen.getByLabelText("Bio")).toHaveValue("Rascunho");
        expect(updateAboutMock).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(screen.queryByLabelText("Bio")).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Edit bio" }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Edit bio" }));
        expect(screen.getByLabelText("Bio")).toHaveValue("");
    });

    it("disables other section and photo triggers while a save is pending", async () => {
        let resolveSave!: (user: User) => void;
        updateAboutMock.mockImplementation(
            () =>
                new Promise<User>((resolve) => {
                    resolveSave = resolve;
                }),
        );
        await renderLoadedEditor();

        fireEvent.click(screen.getByRole("button", { name: "Edit bio" }));
        fireEvent.change(screen.getByLabelText("Bio"), {
            target: { value: "Nova bio" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save bio" }));

        await waitFor(() =>
            expect(updateAboutMock).toHaveBeenCalledTimes(1),
        );
        expect(
            screen.getByRole("button", { name: "Edit status" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("button", { name: "Edit interests" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("button", { name: "Edit languages" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("button", { name: "Edit profile details" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("button", { name: "Change photo" }),
        ).toBeDisabled();

        await act(async () => {
            resolveSave(makeUser({ bio: "Nova bio" }));
        });

        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "Edit status" }),
            ).toBeEnabled(),
        );
        expect(
            screen.getByRole("button", { name: "Change photo" }),
        ).toBeEnabled();
    });

    it("uploads and removes the avatar through the existing API and updates the displayed profile", async () => {
        getPublicProfileMock.mockResolvedValue(
            makeProfile({ avatar: "https://img/old.png" }),
        );
        removeAvatarMock.mockResolvedValue(makeUser({ avatar: "" }));
        updateAvatarMock.mockResolvedValue(
            makeUser({ avatar: "https://img/new.png" }),
        );
        const { container } = await renderLoadedEditor();

        expect(
            container.querySelector('img[src="https://img/old.png"]'),
        ).not.toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
        const dialog = await screen.findByRole("dialog", {
            name: "Remove photo?",
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

        await waitFor(() => expect(removeAvatarMock).toHaveBeenCalledTimes(1));
        await waitFor(() =>
            expect(
                container.querySelector('img[src="https://img/old.png"]'),
            ).toBeNull(),
        );
        expect(authState.updateUser).toHaveBeenCalledWith(
            expect.objectContaining({ avatar: "" }),
        );

        const file = new File(["avatar"], "avatar.png", {
            type: "image/png",
        });
        const fileInput = container.querySelector(
            'input[type="file"]',
        ) as HTMLInputElement;
        fireEvent.change(fileInput, { target: { files: [file] } });

        await waitFor(() => expect(updateAvatarMock).toHaveBeenCalledWith(file));
        await waitFor(() =>
            expect(
                container.querySelector('img[src="https://img/new.png"]'),
            ).not.toBeNull(),
        );
        expect(showToastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "success" }),
        );
    });

    it("gates unverified users with an explanation and no editing controls or write calls", async () => {
        authState.user = makeUser({ verified: false });
        const { container } = await renderLoadedEditor(
            "/profile/edit#status",
        );

        expect(
            screen.getByRole("heading", {
                level: 2,
                name: "Verify your email to edit your profile",
            }),
        ).toBeInTheDocument();
        expect(container.querySelector('input[type="file"]')).toBeNull();
        expect(
            screen.queryByRole("textbox", { name: "Status" }),
        ).not.toBeInTheDocument();
        for (const name of [
            "Edit status",
            "Edit bio",
            "Edit interests",
            "Edit profile details",
            "Edit languages",
            "Change photo",
            "Remove photo",
        ]) {
            expect(
                screen.queryByRole("button", { name }),
            ).not.toBeInTheDocument();
        }
        expect(updateAboutMock).not.toHaveBeenCalled();
        expect(updateAvatarMock).not.toHaveBeenCalled();
        expect(removeAvatarMock).not.toHaveBeenCalled();
        expect(
            screen.getByRole("link", { name: "Go to Account settings" }),
        ).toHaveAttribute("href", "/settings/account");

        const notice = screen
            .getByRole("heading", {
                level: 2,
                name: "Verify your email to edit your profile",
            })
            .closest("section");
        expect(notice).toHaveFocus();
        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    });

    it("opens, scrolls, and focuses the status editor once for a verified #status hash", async () => {
        await renderLoadedEditor("/profile/edit#status");

        const statusInput = await screen.findByRole("textbox", {
            name: "Status",
        });
        await waitFor(() => expect(statusInput).toHaveFocus());
        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);

        statusInput.blur();
        fireEvent.change(statusInput, { target: { value: "Ocupado" } });
        expect(statusInput).not.toHaveFocus();
        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByRole("button", { name: "Cancel status edit" }),
        );
        expect(
            screen.queryByRole("textbox", { name: "Status" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Edit status" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Edit status" }),
        ).toHaveFocus();
        expect(statusInput).not.toBeInTheDocument();
        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Edit status" }));
        expect(
            screen.getByRole("textbox", { name: "Status" }),
        ).not.toHaveFocus();
        expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    });
});
