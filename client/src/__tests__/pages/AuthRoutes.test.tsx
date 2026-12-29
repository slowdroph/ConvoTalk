import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import {
    MemoryRouter,
    useLocation,
    useNavigationType,
} from "react-router-dom";
import i18n from "../../i18n";
import type { LanguageCode } from "@shared/i18n";
import LoginPage from "../../pages/LoginPage";
import RegisterPage from "../../pages/RegisterPage";

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({
        login: vi.fn(),
        register: vi.fn(),
        user: null,
        loading: false,
    }),
}));

vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => null,
}));

function LocationProbe() {
    const location = useLocation();
    const navigationType = useNavigationType();
    return (
        <p data-testid="location">
            {location.pathname}
            {location.search}|{navigationType}
        </p>
    );
}

function renderPage(node: ReactNode, initialEntry: string) {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[initialEntry]}>
                {node}
                <LocationProbe />
            </MemoryRouter>
        </HelmetProvider>,
    );
}

function localizedPath(language: LanguageCode, path: string) {
    const prefix =
        language === "pt-BR"
            ? "/pt-br"
            : language === "en"
              ? ""
              : `/${language}`;
    return `${prefix}${path}`;
}

afterEach(() => {
    cleanup();
});

describe("canonical auth routes", () => {
    it("LoginPage only renders the login form", async () => {
        await i18n.changeLanguage("pt-BR");
        renderPage(<LoginPage />, "/pt-br/login");

        expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
        expect(
            screen.queryByLabelText(i18n.getFixedT("pt-BR", "auth")("register.fields.name")),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("navigation", {
                name: i18n.getFixedT("pt-BR", "auth")("tabs.switchLabel"),
            }),
        ).toBeInTheDocument();
    });

    it.each([
        ["/login?mode=register", "/register"],
        ["/en/login?mode=register", "/register"],
        ["/es/login?mode=register", "/es/register"],
        ["/pt-br/login?mode=register", "/pt-br/register"],
        ["/fr/login?mode=register", "/fr/register"],
    ])("old URL %s replace-redirects to %s", async (from, to) => {
        renderPage(<LoginPage />, from);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                `${to}|REPLACE`,
            ),
        );
    });

    it("AuthTabs are localized links with a clear current page", async () => {
        await i18n.changeLanguage("pt-BR");
        renderPage(<LoginPage />, "/pt-br/login");

        const nav = screen.getByRole("navigation", {
            name: i18n.getFixedT("pt-BR", "auth")("tabs.switchLabel"),
        });
        const login = within(nav).getByRole("link", {
            name: i18n.getFixedT("pt-BR", "auth")("tabs.login"),
        });
        const register = within(nav).getByRole("link", {
            name: i18n.getFixedT("pt-BR", "auth")("tabs.register"),
        });

        expect(nav).toContainElement(login);
        expect(login).toHaveAttribute("href", "/pt-br/login");
        expect(register).toHaveAttribute("href", "/pt-br/register");
        expect(login).toHaveAttribute("aria-current", "page");
        expect(register).not.toHaveAttribute("aria-current");
        expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    });

    it("RegisterPage renders register SEO, canonical, heading and localized links", async () => {
        await i18n.changeLanguage("es");
        const t = i18n.getFixedT("es", "auth");
        renderPage(<RegisterPage />, "/es/register");

        await waitFor(() =>
            expect(document.title).toBe(`${t("register.seoTitle")} | ConvoTalk`),
        );
        const canonical = document.head.querySelector(
            'link[rel="canonical"]',
        );
        expect(canonical).toHaveAttribute(
            "href",
            "https://convotalk.live/es/register",
        );
        const description = document.head.querySelector(
            'meta[name="description"]',
        );
        expect(description).toHaveAttribute(
            "content",
            t("register.seoDescription"),
        );
        expect(
            screen.getByRole("heading", { name: t("register.heading") }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: t("register.steps.account.title") }),
        ).toBeInTheDocument();

        const nav = screen.getByRole("navigation", {
            name: t("tabs.switchLabel"),
        });
        const register = within(nav).getByRole("link", {
            name: t("tabs.register"),
        });
        const login = within(nav).getByRole("link", { name: t("tabs.login") });
        expect(register).toHaveAttribute("href", "/es/register");
        expect(register).toHaveAttribute("aria-current", "page");
        expect(login).toHaveAttribute("href", "/es/login");

        const footer = screen.getByText(t("register.haveAccount"))
            .parentElement as HTMLElement;
        const footerLogin = within(footer).getByRole("link", {
            name: t("register.loginLink"),
        });
        expect(footerLogin).toHaveAttribute("href", "/es/login");
    });

    it.each(["pt-BR", "en", "es", "fr"] as LanguageCode[])(
        "%s register links stay localized",
        async (language) => {
            await i18n.changeLanguage(language);
            const t = i18n.getFixedT(language, "auth");
            renderPage(<RegisterPage />, localizedPath(language, "/register"));

            const nav = screen.getByRole("navigation", {
                name: t("tabs.switchLabel"),
            });
            expect(
                within(nav).getByRole("link", { name: t("tabs.register") }),
            ).toHaveAttribute("href", localizedPath(language, "/register"));
            expect(
                within(nav).getByRole("link", { name: t("tabs.login") }),
            ).toHaveAttribute("href", localizedPath(language, "/login"));
            const footer = screen.getByText(t("register.haveAccount"))
                .parentElement as HTMLElement;
            expect(
                within(footer).getByRole("link", {
                    name: t("register.loginLink"),
                }),
            ).toHaveAttribute("href", localizedPath(language, "/login"));
        },
    );
});
