import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../App";
import i18n from "../../i18n";

const authState = vi.hoisted(() => ({
    user: null as { _id: string; name: string } | null,
    loading: false,
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({
        ...authState,
        login: vi.fn(),
        register: vi.fn(),
        updateUser: vi.fn(),
        refreshUser: vi.fn(),
        setMessageQuota: vi.fn(),
        logout: vi.fn(),
    }),
}));

vi.mock("../../hooks/useLanguage", () => ({
    useLanguage: () => ({
        language: "en",
        isSyncing: false,
        setLanguage: vi.fn(),
    }),
}));

vi.mock("../../providers/LanguageProvider", () => ({
    LanguageProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("../../providers/SocketProvider", () => ({
    SocketProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("../../components/ScrollToTop", () => ({
    default: () => null,
}));

vi.mock("../../layouts/AppLayout", async () => {
    const { Outlet } = await import("react-router-dom");
    return {
        default: () => (
            <div data-testid="app-layout">
                <Outlet />
            </div>
        ),
    };
});

vi.mock("../../pages/ActivityPage", () => ({
    default: () => <div data-testid="activity-page">Activity page</div>,
}));

vi.mock("../../pages/LoginPage", () => ({
    default: () => <div data-testid="login-page">Login page</div>,
}));

vi.mock("../../pages/NotFoundPage", () => ({
    default: () => <div data-testid="not-found-page">Not found</div>,
}));

vi.mock("../../features/settings/SettingsOverviewPage", () => ({
    default: () => null,
}));

vi.mock("../../features/settings/SettingsSectionPage", () => ({
    default: () => null,
}));

async function renderAt(path: string) {
    window.history.pushState({}, "", path);
    render(<App />);
}

beforeEach(async () => {
    await i18n.changeLanguage("en");
    authState.user = null;
    authState.loading = false;
});

afterEach(() => {
    cleanup();
    window.history.pushState({}, "", "/");
});

describe("Activity route", () => {
    it("keeps /activity private and redirects unauthenticated users to login", async () => {
        await renderAt("/activity");

        await waitFor(() =>
            expect(screen.getByTestId("login-page")).toBeInTheDocument(),
        );
        expect(window.location.pathname).toBe("/login");
        expect(
            screen.queryByTestId("activity-page"),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByTestId("app-layout"),
        ).not.toBeInTheDocument();
    });

    it("renders the lazy /activity page inside the authenticated layout", async () => {
        authState.user = { _id: "user-1", name: "Ana" };
        await renderAt("/activity");

        const page = await screen.findByTestId("activity-page");
        expect(page).toBeInTheDocument();
        expect(screen.getByTestId("app-layout")).toContainElement(page);
        expect(window.location.pathname).toBe("/activity");
    });

    it("does not expose a locale-prefixed Activity route", async () => {
        authState.user = { _id: "user-1", name: "Ana" };
        await renderAt("/pt-br/activity");

        await waitFor(() =>
            expect(screen.getByTestId("not-found-page")).toBeInTheDocument(),
        );
        expect(
            screen.queryByTestId("activity-page"),
        ).not.toBeInTheDocument();
    });
});
