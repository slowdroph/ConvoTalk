/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import type { LanguageCode } from "@shared/i18n";
import NotFoundPage from "../../pages/NotFoundPage";
import NotFoundContent from "../../components/NotFoundContent";
import { setNotificationBadge, setPageTitle } from "../../lib/pageTitle";

const auth = vi.hoisted(() => ({
    current: {
        user: null as { _id: string; name: string } | null,
        loading: false,
    },
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => auth.current,
}));

const LOGGED_IN_USER = { _id: "user-1", name: "Alice" };

const LOCALE_ENTRIES: Array<[LanguageCode, string]> = [
    ["en", ""],
    ["es", "/es"],
    ["pt-BR", "/pt-br"],
    ["fr", "/fr"],
];

function renderAt(pathname: string) {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[pathname]}>
                <NotFoundPage />
            </MemoryRouter>
        </HelmetProvider>,
    );
}

function robotsMeta() {
    return document.head.querySelector('meta[name="robots"]');
}

function resetHead() {
    document.head
        .querySelectorAll(
            'title, [data-rh], meta[name="robots"], meta[name="description"], link[rel="canonical"], link[rel="alternate"]',
        )
        .forEach((node) => node.remove());
}

async function expectNoIndexableLinks() {
    expect(document.head.querySelectorAll("title")).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelectorAll('link[rel="alternate"][hreflang]')).toHaveLength(0);
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
    await waitFor(() =>
        expect(robotsMeta()).toHaveAttribute("content", "noindex, nofollow"),
    );
}

beforeEach(async () => {
    auth.current = { user: null, loading: false };
    setPageTitle(null);
    setNotificationBadge(0);
    resetHead();
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

afterEach(() => {
    cleanup();
    setPageTitle(null);
    setNotificationBadge(0);
    resetHead();
});

describe("top-level NotFoundPage", () => {
    it("shows localized Home and Sign in actions to logged-out visitors with noindex SEO", async () => {
        renderAt("/this-does-not-exist");

        expect(screen.getByRole("main")).toBeInTheDocument();
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeInTheDocument();
        expect(screen.getByText("404")).toBeInTheDocument();
        expect(
            screen.getByText(
                "The link may be broken, or the page may have been moved.",
            ),
        ).toBeInTheDocument();

        const home = screen.getByRole("link", { name: "Back to home" });
        const signIn = screen.getByRole("link", { name: "Sign in" });
        expect(home).toHaveAttribute("href", "/");
        expect(signIn).toHaveAttribute("href", "/login");
        expect(home).toHaveClass("min-h-11");
        expect(signIn).toHaveClass("min-h-11");
        expect(screen.queryByRole("link", { name: "Go to chat" })).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Discover people" }),
        ).not.toBeInTheDocument();

        await waitFor(() =>
            expect(document.title).toBe("Page not found | ConvoTalk"),
        );
        await expectNoIndexableLinks();
        await waitFor(() =>
            expect(
                document.head.querySelector('meta[name="description"]'),
            ).toHaveAttribute(
                "content",
                "The link may be broken, or the page may have been moved.",
            ),
        );
    });

    it("shows Chat and Discover actions to logged-in users", async () => {
        auth.current = { user: LOGGED_IN_USER, loading: false };
        renderAt("/this-does-not-exist");

        const chat = screen.getByRole("link", { name: "Go to chat" });
        const discover = screen.getByRole("link", { name: "Discover people" });
        expect(chat).toHaveAttribute("href", "/chat");
        expect(discover).toHaveAttribute("href", "/discover");
        expect(chat).toHaveClass("min-h-11");
        expect(discover).toHaveClass("min-h-11");
        expect(screen.queryByRole("link", { name: "Back to home" })).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();

        await waitFor(() =>
            expect(document.title).toBe("Page not found | ConvoTalk"),
        );
        await expectNoIndexableLinks();
    });

    it("does not flash auth actions while auth is loading and reserves the action row", async () => {
        auth.current = { user: null, loading: true };
        const { container, rerender } = render(
            <HelmetProvider>
                <MemoryRouter initialEntries={["/this-does-not-exist"]}>
                    <NotFoundPage />
                </MemoryRouter>
            </HelmetProvider>,
        );

        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(screen.queryAllByRole("link")).toHaveLength(0);
        const actionRow = container.querySelector('[aria-busy="true"]');
        expect(actionRow).not.toBeNull();
        expect(actionRow).toHaveClass("min-h-12");

        auth.current = { user: null, loading: false };
        rerender(
            <HelmetProvider>
                <MemoryRouter initialEntries={["/this-does-not-exist"]}>
                    <NotFoundPage />
                </MemoryRouter>
            </HelmetProvider>,
        );

        expect(screen.getByRole("link", { name: "Back to home" })).toBeVisible();
        expect(screen.getByRole("link", { name: "Sign in" })).toBeVisible();
    });

    it.each(LOCALE_ENTRIES)(
        "renders %s copy, title and localized actions for an unknown localized path",
        async (language, prefix) => {
            await act(async () => {
                await i18n.changeLanguage(language);
            });
            const t = i18n.getFixedT(language, "common");
            renderAt(`${prefix}/this-does-not-exist`);

            expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
            expect(
                screen.getByRole("heading", {
                    level: 1,
                    name: t("notFound.heading"),
                }),
            ).toBeInTheDocument();
            expect(screen.getByText(t("notFound.description"))).toBeInTheDocument();
            expect(screen.getByRole("link", { name: t("notFound.home") })).toHaveAttribute(
                "href",
                prefix || "/",
            );
            expect(
                screen.getByRole("link", { name: t("notFound.signIn") }),
            ).toHaveAttribute("href", `${prefix}/login`);

            await waitFor(() =>
                expect(document.title).toBe(`${t("notFound.title")} | ConvoTalk`),
            );
            await expectNoIndexableLinks();
        },
    );

    it("renders localized signed-in actions for a locale-prefixed unknown path", async () => {
        await act(async () => {
            await i18n.changeLanguage("fr");
        });
        const t = i18n.getFixedT("fr", "common");
        auth.current = { user: LOGGED_IN_USER, loading: false };
        renderAt("/fr/this-does-not-exist");

        expect(
            screen.getByRole("link", { name: t("notFound.chat") }),
        ).toHaveAttribute("href", "/chat");
        expect(
            screen.getByRole("link", { name: t("notFound.discover") }),
        ).toHaveAttribute("href", "/discover");
    });

    it("falls back to the active language for an unsupported locale prefix", async () => {
        renderAt("/de/this-does-not-exist");

        expect(
            screen.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
            "href",
            "/",
        );
        expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
            "href",
            "/login",
        );
        await waitFor(() =>
            expect(document.title).toBe("Page not found | ConvoTalk"),
        );
    });
});

describe("shared NotFoundContent", () => {
    it("owns only the heading/copy/actions and never writes a title or SEO tags", () => {
        document.title = "Sentinel";
        const view = render(
            <MemoryRouter initialEntries={["/settings/not-a-section"]}>
                <NotFoundContent />
            </MemoryRouter>,
        );

        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
        expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
        expect(document.title).toBe("Sentinel");
        view.unmount();
    });

    it("contains no hard-coded English copy in the 404 components", () => {
        const root = resolve(process.cwd(), "src");
        const files = [
            resolve(root, "pages/NotFoundPage.tsx"),
            resolve(root, "components/NotFoundContent.tsx"),
        ];
        const forbidden = [
            "Page not found",
            "This page doesn't exist",
            "The link may be broken",
            "Back to home",
            "Sign in",
            "Go to chat",
            "Discover people",
        ];

        for (const file of files) {
            const source = readFileSync(file, "utf8");
            for (const copy of forbidden) {
                expect(source, `${file} contains ${copy}`).not.toContain(copy);
            }
        }

        const notFoundPageSource = readFileSync(files[0], "utf8");
        const notFoundContentSource = readFileSync(files[1], "utf8");
        expect(notFoundPageSource).not.toContain("usePageTitle");
        expect(notFoundPageSource).toContain("<SEO");
        expect(notFoundContentSource).not.toMatch(/<SEO\b|usePageTitle/);
    });
});
