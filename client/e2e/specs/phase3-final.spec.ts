import { test, expect, type Locator, type Page } from "@playwright/test";
import { login, roomButton } from "../helpers";

const VIEWPORTS = [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
] as const;

async function expectNoIndexableHead(page: Page, title: string) {
    await expect(page).toHaveTitle(title, { timeout: 10_000 });
    const robots = page.locator('head meta[name="robots"]');
    await expect(robots).toHaveCount(1);
    await expect(robots).toHaveAttribute("content", "noindex, nofollow");
    await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0);
    await expect(
        page.locator('head link[rel="alternate"][hreflang]'),
    ).toHaveCount(0);
    await expect(page.locator('head meta[property="og:url"]')).toHaveCount(0);
}

async function expectActionTarget(locator: Locator) {
    const box = await locator.boundingBox();
    expect(box, "action link should be visible").not.toBeNull();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
}

async function expectNoHorizontalOverflow(
    page: Page,
    route: string,
    width: number,
) {
    await page.goto(route);
    await page.waitForTimeout(400);
    const metrics = await page.evaluate(() => ({
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
    }));
    expect(
        Math.max(metrics.documentWidth, metrics.bodyWidth),
        `${route} overflows horizontally at ${width}px`,
    ).toBeLessThanOrEqual(metrics.viewportWidth + 1);
}

test.describe("Phase 3 final checks", () => {
    test("logged-out top-level 404 is localized, noindex, and keyboard operable", async ({
        page,
    }) => {
        await page.goto("/this-does-not-exist");

        await expect(page.getByRole("main")).toBeVisible();
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.getByText("404", { exact: true })).toBeVisible();
        await expectNoIndexableHead(page, "Page not found | ConvoTalk");
        await expect(
            page.locator('head meta[name="description"]'),
        ).toHaveAttribute(
            "content",
            "The link may be broken, or the page may have been moved.",
        );

        const home = page.getByRole("link", {
            name: "Back to home",
            exact: true,
        });
        const signIn = page.getByRole("link", {
            name: "Sign in",
            exact: true,
        });
        await expect(home).toHaveAttribute("href", "/");
        await expect(signIn).toHaveAttribute("href", "/login");
        await expectActionTarget(home);
        await expectActionTarget(signIn);
        await expect(
            page.getByRole("link", { name: "Go to chat" }),
        ).toHaveCount(0);

        await page.keyboard.press("Tab");
        await expect(home).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(signIn).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/login$/);
        await expect(page).toHaveTitle("Log in | ConvoTalk");

        await page.goBack();
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await home.click();
        await expect(page).toHaveURL(/\/$/);
        await page.goBack();
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await page.goForward();
        await expect(page).toHaveURL(/\/$/);
    });

    test("locale-prefixed unknown paths render the path locale 404 and fall back safely", async ({
        page,
    }) => {
        await page.goto("/es/esta-pagina-no-existe");

        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "Esta página no existe",
            }),
        ).toBeVisible();
        await expect(
            page.getByText(
                "Es posible que el enlace esté roto o que la página se haya movido.",
            ),
        ).toBeVisible();
        await expectNoIndexableHead(
            page,
            "Página no encontrada | ConvoTalk",
        );

        const home = page.getByRole("link", {
            name: "Volver al inicio",
            exact: true,
        });
        const signIn = page.getByRole("link", {
            name: "Iniciar sesión",
            exact: true,
        });
        await expect(home).toHaveAttribute("href", "/es");
        await expect(signIn).toHaveAttribute("href", "/es/login");
        await expect(
            page.getByRole("link", { name: "Back to home" }),
        ).toHaveCount(0);
        await home.click();
        await expect(page).toHaveURL(/\/es$/);

        await page.goto("/de/this-does-not-exist");
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await expectNoIndexableHead(page, "Page not found | ConvoTalk");
    });

    test("signed-in top-level 404 offers Chat and Discover without indexable metadata", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/this-does-not-exist");

        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expectNoIndexableHead(page, "Page not found | ConvoTalk");

        const chat = page.getByRole("link", {
            name: "Go to chat",
            exact: true,
        });
        const discover = page.getByRole("link", {
            name: "Discover people",
            exact: true,
        });
        await expect(chat).toHaveAttribute("href", "/chat");
        await expect(discover).toHaveAttribute("href", "/discover");
        await expectActionTarget(chat);
        await expectActionTarget(discover);
        await expect(
            page.getByRole("link", { name: "Back to home" }),
        ).toHaveCount(0);
        await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(
            0,
        );

        await discover.click();
        await expect(page).toHaveURL(/\/discover$/);
        await expect(page).toHaveTitle("Discover people | ConvoTalk", {
            timeout: 10_000,
        });
    });

    test("invalid settings slug stays in the shell without SEO while deeper unknowns use the top-level 404", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/settings/not-a-section");

        await expect(page.locator("#main-content")).toBeVisible();
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page).toHaveTitle("Page not found | ConvoTalk");
        await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);
        await expect(
            page.locator('head link[rel="canonical"]'),
        ).toHaveCount(0);
        await expect(
            page.locator('head link[rel="alternate"][hreflang]'),
        ).toHaveCount(0);

        const settingsNav = page.getByRole("navigation", {
            name: "Settings sections",
        });
        await expect(settingsNav).toBeVisible();
        await expect(settingsNav.locator('[aria-current="page"]')).toHaveCount(
            0,
        );

        const chat = page.getByRole("link", {
            name: "Go to chat",
            exact: true,
        });
        const discover = page.getByRole("link", {
            name: "Discover people",
            exact: true,
        });
        await expect(chat).toHaveAttribute("href", "/chat");
        await expect(discover).toHaveAttribute("href", "/discover");
        await expectActionTarget(chat);
        await expectActionTarget(discover);

        await settingsNav
            .getByRole("link", { name: "Account", exact: true })
            .click();
        await expect(page).toHaveURL(/\/settings\/account$/);
        await expect(
            page.getByRole("heading", { level: 1, name: "Account" }),
        ).toBeVisible();
        await expect(page).toHaveTitle("Account \u00b7 Settings | ConvoTalk");

        await page.goto("/settings/privacy");
        await expect(page.locator("#main-content")).toBeVisible();
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await expect(page).toHaveTitle("Page not found | ConvoTalk");

        await page.goto("/settings/account/unknown");
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "This page doesn't exist",
            }),
        ).toBeVisible();
        await expectNoIndexableHead(page, "Page not found | ConvoTalk");
        await expect(page.locator("#main-content")).toHaveCount(0);
        await expect(
            page.getByRole("navigation", { name: "Settings sections" }),
        ).toHaveCount(0);
    });

    test("sets one meaningful title for every app route and settings section", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        await login(page, "alice@e2e.com", "senha123");

        const expectRouteTitle = async (route: string, title: string) => {
            await page.goto(route);
            await expect(page).toHaveTitle(title, { timeout: 10_000 });
        };

        await expectRouteTitle("/chat", "Sala E2E | ConvoTalk");
        await expect(roomButton(page)).toBeVisible({ timeout: 10_000 });
        await roomButton(page).click();
        await expect(page).toHaveURL(/\/chat\/[^/]+$/);
        await expect(page).toHaveTitle("Sala E2E | ConvoTalk");

        await expectRouteTitle("/feed", "Feed | ConvoTalk");
        await expectRouteTitle("/discover", "Discover people | ConvoTalk");
        await expectRouteTitle("/discover/groups", "Discover groups | ConvoTalk");
        await expectRouteTitle("/friends", "Friends | ConvoTalk");
        await expectRouteTitle("/friends?tab=incoming", "Friends | ConvoTalk");
        await expectRouteTitle("/friends?tab=outgoing", "Friends | ConvoTalk");
        await expectRouteTitle("/profile", "Alice E2E | ConvoTalk");
        await expectRouteTitle("/profile/edit", "Edit profile | ConvoTalk");
        await expectRouteTitle("/settings", "Settings | ConvoTalk");

        const sections = [
            ["account", "Account"],
            ["security", "Security & Access"],
            ["sessions", "Active Sessions"],
            ["appearance", "Appearance"],
            ["language", "Language"],
            ["notifications", "Notifications"],
            ["blocked", "Blocked Users"],
            ["danger", "Danger Zone"],
        ] as const;
        for (const [slug, label] of sections) {
            await page.goto(`/settings/${slug}`);
            await expect(
                page.getByRole("heading", { level: 1, name: label }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(page).toHaveTitle(
                `${label} \u00b7 Settings | ConvoTalk`,
                { timeout: 10_000 },
            );
        }

        await expectRouteTitle(
            "/settings/not-a-section",
            "Page not found | ConvoTalk",
        );

        await page.goto("/friends");
        await expect(page.getByText("Bob E2E")).toBeVisible({
            timeout: 10_000,
        });
        await page
            .getByRole("link", { name: "View Bob E2E's profile" })
            .click();
        await expect(page).toHaveURL(/\/profile\/[^/]+$/);
        await expect(page).toHaveTitle("Bob E2E | ConvoTalk", {
            timeout: 10_000,
        });
    });

    test("public auth pages use localized SEO titles, canonical URLs, and locale switching", async ({
        page,
    }) => {
        await page.goto("/login");
        await expect(page).toHaveTitle("Log in | ConvoTalk");
        await expect(
            page.locator('head link[rel="canonical"]'),
        ).toHaveAttribute("href", "https://convotalk.live/login");
        await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);

        await page
            .getByRole("button", { name: "Select language" })
            .first()
            .click();
        await page
            .getByRole("menuitemradio", { name: /Español/ })
            .click();
        await expect(page).toHaveURL(/\/es\/login$/);
        await expect(page).toHaveTitle("Iniciar sesión | ConvoTalk", {
            timeout: 10_000,
        });
        await expect(
            page.locator('head link[rel="canonical"]'),
        ).toHaveAttribute("href", "https://convotalk.live/es/login");

        await page.goto("/register");
        await expect(page).toHaveTitle("Create your account | ConvoTalk");
        await expect(
            page.locator('head link[rel="canonical"]'),
        ).toHaveAttribute("href", "https://convotalk.live/register");
        await expect(
            page.locator('head link[rel="alternate"][hreflang]'),
        ).toHaveCount(5);
        await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);

        await page.goto("/es/register");
        await expect(page).toHaveTitle("Crear una cuenta | ConvoTalk");
        await expect(
            page.locator('head link[rel="canonical"]'),
        ).toHaveAttribute("href", "https://convotalk.live/es/register");
    });

    test("updates app titles after switching the interface language", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/settings/language");

        await expect(
            page.getByRole("heading", { level: 1, name: "Language" }),
        ).toBeVisible({ timeout: 10_000 });
        await expect(page).toHaveTitle("Language \u00b7 Settings | ConvoTalk");

        await page.locator("#interface-language").click();
        await page
            .getByRole("menuitemradio", { name: /Español/ })
            .click();
        await expect(page).toHaveTitle("Idioma \u00b7 Configuración | ConvoTalk", {
            timeout: 10_000,
        });
        await expect(page).toHaveURL(/\/settings\/language$/);
        await expect(
            page.getByRole("heading", { level: 1, name: "Idioma" }),
        ).toBeVisible();

        await page.locator("#interface-language").click();
        await page
            .getByRole("menuitemradio", { name: /English/ })
            .click();
        await expect(page).toHaveTitle("Language \u00b7 Settings | ConvoTalk", {
            timeout: 10_000,
        });
        await expect(
            page.getByRole("heading", { level: 1, name: "Language" }),
        ).toBeVisible();
    });

    test("uses the localized Chat fallback title when a user has no conversations", async ({
        page,
    }) => {
        await login(page, "carol@e2e.com", "senha123");
        await expect(page).toHaveTitle("Chat | ConvoTalk", {
            timeout: 10_000,
        });
    });

    test("prefixes app titles with unread counts when another conversation receives a message", async ({
        page,
        browser,
    }) => {
        test.setTimeout(120_000);
        await login(page, "alice@e2e.com", "senha123");

        const createTrigger = page
            .getByRole("button", { name: "Create group", exact: true })
            .first();
        await expect(createTrigger).toBeVisible({ timeout: 10_000 });
        await createTrigger.click();

        const dialog = page.getByRole("dialog", { name: "Create group" });
        await expect(dialog).toBeVisible();
        const groupName = `Unread E2E ${Date.now()}`;
        await dialog.getByLabel("Group name").fill(groupName);
        await dialog
            .getByRole("button", { name: "Create group", exact: true })
            .click();

        await expect(page).toHaveURL(/\/chat\/[^/]+$/, { timeout: 10_000 });
        await expect(page).toHaveTitle(`${groupName} | ConvoTalk`, {
            timeout: 10_000,
        });

        const bobContext = await browser.newContext();
        const bobPage = await bobContext.newPage();
        try {
            await login(bobPage, "bob@e2e.com", "senha123");
            await roomButton(bobPage).click({ timeout: 10_000 });
            const messageInput = bobPage.getByLabel("Write a message");
            await expect(messageInput).toBeVisible({ timeout: 10_000 });
            await messageInput.fill(`unread-${Date.now()}`);
            await bobPage
                .getByRole("button", { name: "Send message" })
                .click();

            await expect(page).toHaveTitle(`(1) ${groupName} | ConvoTalk`, {
                timeout: 10_000,
            });
        } finally {
            await bobContext.close();
        }

        await page.goto("/friends");
        await expect(page).toHaveTitle("Friends | ConvoTalk", {
            timeout: 10_000,
        });
    });

    test("touched public routes do not overflow horizontally across viewports", async ({
        page,
    }) => {
        test.setTimeout(120_000);
        for (const viewport of VIEWPORTS) {
            await page.setViewportSize(viewport);
            for (const route of [
                "/login",
                "/register",
                "/this-does-not-exist",
                "/es/esta-pagina-no-existe",
            ]) {
                await expectNoHorizontalOverflow(page, route, viewport.width);
            }
        }
    });

    test("touched app routes do not overflow horizontally across viewports", async ({
        page,
    }) => {
        test.setTimeout(180_000);
        await login(page, "alice@e2e.com", "senha123");
        const routes = [
            "/chat",
            "/feed",
            "/discover",
            "/discover/groups",
            "/friends",
            "/profile",
            "/profile/edit",
            "/settings",
            "/settings/appearance",
            "/settings/not-a-section",
        ];
        for (const viewport of VIEWPORTS) {
            await page.setViewportSize(viewport);
            for (const route of routes) {
                await expectNoHorizontalOverflow(page, route, viewport.width);
            }
        }
    });

    test("primary navigation is operable from the keyboard", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/feed");
        await expect(page.locator("#main-content")).toBeVisible({
            timeout: 10_000,
        });

        const nav = page.getByRole("navigation", { name: "Main navigation" });
        await expect(nav).toBeVisible();

        await page.keyboard.press("Tab");
        await expect(
            page.getByRole("link", { name: "Skip to content" }),
        ).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(
            page.getByRole("link", { name: "Go to chat" }),
        ).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(
            nav.getByRole("link", { name: /^Chat/ }),
        ).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(
            nav.getByRole("link", { name: /^Feed/ }),
        ).toBeFocused();
        await page.keyboard.press("Tab");
        const discover = nav.getByRole("link", { name: /^Discover/ });
        await expect(discover).toBeFocused();
        await page.keyboard.press("Enter");

        await expect(page).toHaveURL(/\/discover$/);
        await expect(
            page.getByRole("heading", { level: 1, name: "Discover people" }),
        ).toBeVisible({ timeout: 10_000 });
    });

    test("skip link is the first focus target and moves focus to main content", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/feed");
        await expect(page.locator("#main-content")).toBeVisible({
            timeout: 10_000,
        });

        await page.keyboard.press("Tab");
        const skip = page.getByRole("link", { name: "Skip to content" });
        await expect(skip).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.locator("#main-content")).toBeFocused();
    });
});
