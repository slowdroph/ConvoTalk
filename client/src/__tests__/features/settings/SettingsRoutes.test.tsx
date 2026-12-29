import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import {
    MemoryRouter,
    Route,
    Routes,
    useNavigationType,
} from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../../i18n";
import SettingsOverviewPage from "../../../features/settings/SettingsOverviewPage";
import SettingsSectionPage from "../../../features/settings/SettingsSectionPage";
import {
    SETTINGS_CATEGORIES,
    SETTINGS_SECTIONS,
} from "../../../features/settings/config";
import SettingsPage from "../../../pages/SettingsPage";

vi.mock("../../../hooks/useAuth", () => ({
    useAuth: () => ({
        user: {
            _id: "u1",
            name: "Alice",
            email: "alice@example.com",
            avatar: "",
            verified: true,
        },
        loading: false,
    }),
}));

vi.mock("../../../components/Settings/ProfileForm", () => ({
    default: () => <div data-testid="section-account" />,
}));
vi.mock("../../../components/Settings/PasswordForm", () => ({
    default: () => <div data-testid="section-security" />,
}));
vi.mock("../../../components/Settings/SessionManager", () => ({
    default: () => <div data-testid="section-sessions" />,
}));
vi.mock("../../../components/Settings/ThemeToggle", () => ({
    default: () => <div data-testid="section-appearance" />,
}));
vi.mock("../../../components/Settings/LanguageSettings", () => ({
    default: () => <div data-testid="section-language" />,
}));
vi.mock("../../../components/Settings/NotificationSettings", () => ({
    default: () => <div data-testid="section-notifications" />,
}));
vi.mock("../../../components/Settings/BlockedUsers", () => ({
    default: () => <div data-testid="section-blocked" />,
}));
vi.mock("../../../features/settings/DangerZoneSection", () => ({
    default: () => <div data-testid="section-danger" />,
}));

function NavigationTypeProbe() {
    return <span data-testid="nav-type">{useNavigationType()}</span>;
}

function renderAt(path: string) {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[path]}>
                <NavigationTypeProbe />
                <Routes>
                    <Route path="/settings" element={<SettingsPage />}>
                        <Route index element={<SettingsOverviewPage />} />
                        <Route path=":section" element={<SettingsSectionPage />} />
                    </Route>
                    <Route path="/profile" element={<div>Profile route</div>} />
                    <Route path="*" element={<div>outer not found</div>} />
                </Routes>
            </MemoryRouter>
        </HelmetProvider>,
    );
}

function hasActivePageLink() {
    return screen.queryAllByRole("link", { current: "page" });
}

beforeEach(async () => {
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

describe("settings routing", () => {
    it("maps all eight fixed slugs to a category and component", () => {
        expect(
            SETTINGS_CATEGORIES.map((category) => category.id),
        ).toEqual(["account", "preferences", "advanced"]);
        expect(SETTINGS_SECTIONS.map((section) => section.id)).toEqual([
            "account",
            "security",
            "sessions",
            "appearance",
            "language",
            "notifications",
            "blocked",
            "danger",
        ]);
        expect(new Set(SETTINGS_SECTIONS.map((section) => section.id)).size).toBe(
            8,
        );
        for (const section of SETTINGS_SECTIONS) {
            expect(section.titleKey).toBeTruthy();
            expect(section.descriptionKey).toBeTruthy();
            expect(typeof section.component).toBe("function");
            expect(
                SETTINGS_CATEGORIES.some(
                    (category) => category.id === section.category,
                ),
            ).toBe(true);
        }
    });

    it("renders the grouped overview with one h1, back to profile, and eight section links", () => {
        renderAt("/settings");

        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole("heading", { level: 1, name: "Settings" }),
        ).toBeInTheDocument();
        expect(document.title).toBe("Settings | ConvoTalk");
        expect(screen.queryAllByRole("tab")).toHaveLength(0);

        const back = screen.getByRole("link", { name: "Back to profile" });
        expect(back).toHaveAttribute("href", "/profile");

        const overviewNav = screen.getByRole("navigation", {
            name: "Settings overview",
        });
        const links = within(overviewNav).getAllByRole("link");
        expect(links).toHaveLength(8);
        expect(links.map((link) => link.getAttribute("href"))).toEqual(
            SETTINGS_SECTIONS.map((section) => `/settings/${section.id}`),
        );
        for (const link of links) {
            expect(link).toHaveClass("min-h-11");
        }
        expect(hasActivePageLink()).toHaveLength(0);
    });

    it.each(
        SETTINGS_SECTIONS.map((section) => [
            section.id,
            section.titleKey,
            section.descriptionKey,
        ]),
    )(
        "direct load %s renders its section, heading, active sidebar link, and title",
        (slug, titleKey, descriptionKey) => {
            renderAt(`/settings/${slug}`);

            const label = i18n.t(titleKey, { ns: "settings" });
            const description = i18n.t(descriptionKey, { ns: "settings" });

            expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
            expect(
                screen.getByRole("heading", { level: 1, name: label }),
            ).toBeInTheDocument();
            expect(screen.getByText(description)).toBeInTheDocument();
            expect(document.title).toBe(`${label} · Settings | ConvoTalk`);
            expect(screen.queryAllByRole("tab")).toHaveLength(0);
            expect(
                screen.getByRole("link", { name: "Back to settings" }),
            ).toHaveAttribute("href", "/settings");

            const active = hasActivePageLink();
            expect(active).toHaveLength(1);
            expect(active[0]).toHaveAccessibleName(label);
            expect(active[0]).toHaveAttribute(
                "href",
                `/settings/${slug}`,
            );
            expect(screen.getByTestId(`section-${slug}`)).toBeInTheDocument();
        },
    );

    it("renders localized in-shell not-found content for an invalid slug without selecting a section", () => {
        renderAt("/settings/not-a-section");

        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeInTheDocument();
        expect(document.title).toBe("Page not found | ConvoTalk");
        expect(screen.getByRole("link", { name: "Go to chat" })).toHaveAttribute(
            "href",
            "/chat",
        );
        expect(
            screen.getByRole("link", { name: "Discover people" }),
        ).toHaveAttribute("href", "/discover");
        expect(hasActivePageLink()).toHaveLength(0);
        expect(screen.queryByTestId(/^section-/)).not.toBeInTheDocument();
        expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
        expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    });

    it("lets unknown nested settings paths fall through to the top-level 404", () => {
        renderAt("/settings/account/extra");
        expect(screen.getByText("outer not found")).toBeInTheDocument();
        expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    });

    it("pushes section links and replaces parent up links", () => {
        renderAt("/settings");
        expect(screen.getByTestId("nav-type")).toHaveTextContent("POP");

        fireEvent.click(screen.getByRole("link", { name: "Account" }));
        expect(screen.getByTestId("nav-type")).toHaveTextContent("PUSH");
        expect(screen.getByTestId("section-account")).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("link", { name: "Back to settings" }),
        );
        expect(screen.getByTestId("nav-type")).toHaveTextContent("REPLACE");
        expect(
            screen.getByRole("heading", { level: 1, name: "Settings" }),
        ).toBeInTheDocument();

        const overviewNav = screen.getByRole("navigation", {
            name: "Settings overview",
        });
        fireEvent.click(
            within(overviewNav).getByRole("link", { name: /^Account/ }),
        );
        expect(screen.getByTestId("nav-type")).toHaveTextContent("PUSH");
        expect(screen.getByTestId("section-account")).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("link", { name: "Back to settings" }),
        );
        expect(screen.getByTestId("nav-type")).toHaveTextContent("REPLACE");
        fireEvent.click(
            screen.getByRole("link", { name: "Back to profile" }),
        );
        expect(screen.getByTestId("nav-type")).toHaveTextContent("REPLACE");
        expect(screen.getByText("Profile route")).toBeInTheDocument();
    });

    it.each(["en", "es", "pt-BR", "fr"] as const)(
        "composes the interpolated section title in %s",
        async (language) => {
            await act(async () => {
                await i18n.changeLanguage(language);
            });
            const tSection = i18n.getFixedT(language, "settings");
            renderAt("/settings/appearance");

            expect(
                screen.getByRole("heading", {
                    level: 1,
                    name: tSection("tabs.appearance"),
                }),
            ).toBeInTheDocument();
            expect(document.title).toBe(
                `${tSection("documentTitle", {
                    section: tSection("tabs.appearance"),
                    settings: tSection("title"),
                })} | ConvoTalk`,
            );
        },
    );

    it("updates the composed document title and headings when the locale changes", async () => {
        renderAt("/settings/account");
        expect(document.title).toBe("Account · Settings | ConvoTalk");

        await act(async () => {
            await i18n.changeLanguage("fr");
        });

        expect(
            screen.getByRole("heading", { level: 1, name: "Compte" }),
        ).toBeInTheDocument();
        expect(document.title).toBe("Compte · Paramètres | ConvoTalk");
        expect(
            screen.getByRole("link", { name: "Retour aux paramètres" }),
        ).toHaveAttribute("href", "/settings");
    });
});
