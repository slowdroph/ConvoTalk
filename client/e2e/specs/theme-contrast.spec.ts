import { test, expect, type Page } from "@playwright/test";
import { login } from "../helpers";
import {
    actionContrast,
    borderContrast,
    focusOutlineContrast,
    placeholderContrast,
    textGradientContrast,
} from "../contrast";

const themes = ["dark", "light"] as const;

const marketingRoutes = [
    "/",
    "/features",
    "/how-it-works",
    "/security",
    "/architecture",
];

async function useTheme(page: Page, theme: (typeof themes)[number]) {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((value) => {
        window.localStorage.setItem("convo-talk-theme", value);
    }, theme);
}

async function usePendingEmailUser(page: Page) {
    await page.route("**/api/auth/login", async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as {
            user: Record<string, unknown>;
        };
        body.user = {
            ...body.user,
            emailPending: true,
            pendingEmail: "pending@e2e.com",
        };
        await route.fulfill({
            response,
            body: JSON.stringify(body),
            contentType: "application/json",
        });
    });
}

async function useSuggestedUserFixture(page: Page) {
    await page.route("**/api/rooms", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: "[]",
        });
    });
    await page.route("**/api/users/suggestions**", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([
                {
                    _id: "suggested-ana",
                    name: "Ana Suggestion",
                    publicId: "ana-s",
                    avatar: "",
                    status: "",
                    country: "BR",
                },
            ]),
        });
    });
}

for (const theme of themes) {
    test.describe(`${theme} theme contrast`, () => {
        test.use({ viewport: { width: 1440, height: 900 } });

        test("marketing CTAs and heading accents remain legible", async ({
            page,
        }) => {
            await useTheme(page, theme);

            for (const route of marketingRoutes) {
                await page.goto(route);
                await expect(page.locator("html")).toHaveAttribute(
                    "data-theme",
                    theme,
                );

                const cta = page
                    .getByRole("link", {
                        name: /^(Create account|Get started)$/,
                    })
                    .first();
                await expect(cta).toBeVisible();
                expect(
                    await actionContrast(cta),
                    `${theme} ${route} CTA`,
                ).toBeGreaterThanOrEqual(4.5);

                await cta.hover();
                expect(
                    await actionContrast(cta),
                    `${theme} ${route} CTA hover`,
                ).toBeGreaterThanOrEqual(4.5);

                const accent = page.locator("h1 span.bg-clip-text").first();
                if ((await accent.count()) > 0) {
                    expect(
                        await textGradientContrast(accent),
                        `${theme} ${route} heading accent`,
                    ).toBeGreaterThanOrEqual(3);
                }
            }
        });

        test("legal page primary links remain legible", async ({ page }) => {
            await useTheme(page, theme);

            for (const route of ["/terms", "/privacy"]) {
                await page.goto(route);
                const headings = page.locator("main h1.text-primary");
                await expect(headings.first()).toBeVisible();
                expect(
                    await actionContrast(headings.first()),
                    `${theme} ${route} accent heading`,
                ).toBeGreaterThanOrEqual(4.5);
            }
        });

        test("auth routes follow theme tokens and placeholder contrast", async ({
            page,
        }) => {
            await useTheme(page, theme);

            const tokenColor = (token: string) =>
                page.evaluate((name) => {
                    const probe = document.createElement("div");
                    probe.style.backgroundColor = `var(${name})`;
                    probe.style.color = `var(${name})`;
                    document.body.appendChild(probe);
                    const style = getComputedStyle(probe);
                    const result = {
                        background: style.backgroundColor,
                        color: style.color,
                    };
                    probe.remove();
                    return result;
                }, token);

            for (const route of [
                "/login",
                "/forgot-password",
                "/reset-password",
                "/verify-email",
                "/confirm-email-change",
            ]) {
                await page.goto(route);
                const shell = page.locator(".auth-shell");
                await expect(shell).toBeVisible();
                await expect(page.locator(".auth-dark")).toHaveCount(0);

                const background = await tokenColor("--color-background");
                const foreground = await tokenColor("--color-on-surface");
                expect(
                    await shell.evaluate(
                        (element) => getComputedStyle(element).backgroundColor,
                    ),
                    `${theme} ${route} shell background`,
                ).toBe(background.background);
                expect(
                    await shell.evaluate(
                        (element) => getComputedStyle(element).color,
                    ),
                    `${theme} ${route} shell text`,
                ).toBe(foreground.color);
            }

            await page.goto("/login");
            const inputSurface = await tokenColor(
                "--color-surface-container-lowest",
            );
            for (const id of ["email", "password"]) {
                const input = page.locator(`#${id}`);
                await expect(input).toBeVisible();
                expect(
                    await input.evaluate(
                        (element) => getComputedStyle(element).backgroundColor,
                    ),
                    `${theme} ${id} input surface`,
                ).toBe(inputSurface.background);
                expect(
                    await placeholderContrast(input),
                    `${theme} ${id} placeholder contrast`,
                ).toBeGreaterThanOrEqual(4.5);
            }

            await page.goto("/forgot-password");
            expect(
                await placeholderContrast(page.locator("#email")),
                `${theme} forgot email placeholder contrast`,
            ).toBeGreaterThanOrEqual(4.5);
        });

        test("auth submit, app CTA, and keyboard focus remain legible", async ({
            page,
        }) => {
            await useTheme(page, theme);

            await page.goto("/login");
            const submit = page.getByRole("button", { name: "Log in" });
            await expect(submit).toBeVisible();
            expect(
                await actionContrast(submit),
                `${theme} login submit`,
            ).toBeGreaterThanOrEqual(4.5);

            const authFocus = await focusOutlineContrast(page, submit);
            expect(
                authFocus.focusVisible,
                `${theme} auth keyboard focus-visible`,
            ).toBe(true);
            expect(
                authFocus.ratio,
                `${theme} auth focus outline contrast`,
            ).toBeGreaterThanOrEqual(3);

            await submit.hover();
            expect(
                await actionContrast(submit),
                `${theme} login submit hover`,
            ).toBeGreaterThanOrEqual(4.5);

            await page.goto("/");
            const navCta = page
                .getByRole("link", { name: "Create account", exact: true })
                .first();
            const focus = await focusOutlineContrast(page, navCta);
            expect(focus.focusVisible, `${theme} keyboard focus-visible`).toBe(true);
            expect(focus.style, `${theme} focus outline style`).not.toBe("none");
            expect(focus.width, `${theme} focus outline width`).toBeGreaterThanOrEqual(2);
            expect(focus.ratio, `${theme} focus outline contrast`).toBeGreaterThanOrEqual(3);

            await login(page, "alice@e2e.com", "senha123");
            await page.goto("/friends");
            await expect(page.getByText("Bob E2E")).toBeVisible({
                timeout: 10_000,
            });
            const message = page.getByRole("button", { name: /^Message$/ }).first();
            await expect(message).toBeVisible();
            expect(
                await actionContrast(message),
                `${theme} friends message CTA`,
            ).toBeGreaterThanOrEqual(4.5);
            await message.hover();
            expect(
                await actionContrast(message),
                `${theme} friends message CTA hover`,
            ).toBeGreaterThanOrEqual(4.5);
        });

        test("settings feedback, selection, and destructive actions remain legible", async ({
            page,
        }) => {
            await useTheme(page, theme);
            await usePendingEmailUser(page);
            await login(page, "alice@e2e.com", "senha123");
            await page
                .getByRole("link", { name: "Settings", exact: true })
                .first()
                .click();
            await expect(page).toHaveURL(/\/settings$/);
            await expect(
                page.getByRole("heading", { level: 1, name: "Settings" }),
            ).toBeVisible();

            await page
                .getByRole("link", { name: "Account", exact: true })
                .first()
                .click();
            await expect(page).toHaveURL(/\/settings\/account$/);

            const warning = page.locator(".bg-warning-surface");
            await expect(warning).toBeVisible();
            await expect(warning).toContainText("pending@e2e.com");
            expect(
                await actionContrast(warning),
                `${theme} settings warning banner`,
            ).toBeGreaterThanOrEqual(4.5);

            const activeTab = page
                .getByRole("link", { name: "Account", exact: true })
                .first();
            await expect(activeTab).toBeVisible();
            await expect(activeTab).toHaveAttribute("aria-current", "page");
            expect(
                await actionContrast(activeTab),
                `${theme} active settings tab`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await borderContrast(activeTab),
                `${theme} active settings tab border`,
            ).toBeGreaterThanOrEqual(3);

            const focus = await focusOutlineContrast(page, activeTab);
            expect(focus.focusVisible, `${theme} settings focus-visible`).toBe(true);
            expect(focus.style, `${theme} settings focus outline style`).not.toBe(
                "none",
            );
            expect(
                focus.width,
                `${theme} settings focus outline width`,
            ).toBeGreaterThanOrEqual(2);
            expect(
                focus.ratio,
                `${theme} settings focus outline contrast`,
            ).toBeGreaterThanOrEqual(3);

            const save = page.getByRole("button", {
                name: "Save changes",
                exact: true,
            });
            await expect(save).toBeVisible();
            expect(
                await actionContrast(save),
                `${theme} settings save`,
            ).toBeGreaterThanOrEqual(4.5);
            await save.hover();
            expect(
                await actionContrast(save),
                `${theme} settings save hover`,
            ).toBeGreaterThanOrEqual(4.5);

            let saveAttempt = 0;
            await page.route("**/api/user/profile", async (route) => {
                if (route.request().method() !== "PUT") {
                    await route.continue();
                    return;
                }
                saveAttempt += 1;
                if (saveAttempt === 1) {
                    const user = await page.evaluate(
                        () =>
                            JSON.parse(
                                window.localStorage.getItem("user") ?? "{}",
                            ) as Record<string, unknown>,
                    );
                    await route.fulfill({
                        status: 200,
                        contentType: "application/json",
                        body: JSON.stringify(user),
                    });
                } else {
                    await route.fulfill({
                        status: 500,
                        contentType: "application/json",
                        body: JSON.stringify({
                            error: { message: "Profile save failed" },
                        }),
                    });
                }
            });

            await save.click();
            const success = page.locator(".bg-success-surface");
            await expect(success).toBeVisible();
            await expect(success).toContainText("Account updated successfully!");
            expect(
                await actionContrast(success),
                `${theme} settings success banner`,
            ).toBeGreaterThanOrEqual(4.5);

            await save.click();
            const error = page.locator(".bg-error-surface");
            await expect(error).toBeVisible();
            await expect(error).toContainText("Profile save failed");
            expect(
                await actionContrast(error),
                `${theme} settings error banner`,
            ).toBeGreaterThanOrEqual(4.5);

            await page
                .getByRole("link", { name: "Security & Access", exact: true })
                .first()
                .click();
            await expect(page).toHaveURL(/\/settings\/security$/);
            const changePassword = page.getByRole("button", {
                name: "Change password",
                exact: true,
            });
            await expect(changePassword).toBeVisible();
            expect(
                await actionContrast(changePassword),
                `${theme} password submit`,
            ).toBeGreaterThanOrEqual(4.5);
            await changePassword.hover();
            expect(
                await actionContrast(changePassword),
                `${theme} password submit hover`,
            ).toBeGreaterThanOrEqual(4.5);

            await page
                .getByRole("link", { name: "Active Sessions", exact: true })
                .first()
                .click();
            await expect(page).toHaveURL(/\/settings\/sessions$/);
            const currentBadge = page
                .locator(".bg-primary-soft.text-primary.border-primary-border")
                .filter({ hasText: /^Current$/ })
                .first();
            await expect(currentBadge).toBeVisible({ timeout: 10_000 });
            expect(
                await actionContrast(currentBadge),
                `${theme} current session badge`,
            ).toBeGreaterThanOrEqual(4.5);

            const signOut = page.getByRole("button", {
                name: "Sign out of this account",
                exact: true,
            });
            await expect(signOut).toBeVisible();
            expect(
                await actionContrast(signOut),
                `${theme} sign out action`,
            ).toBeGreaterThanOrEqual(4.5);
            await signOut.hover();
            expect(
                await actionContrast(signOut),
                `${theme} sign out action hover`,
            ).toBeGreaterThanOrEqual(4.5);

            const dangerTab = page
                .getByRole("link", { name: "Danger Zone", exact: true })
                .first();
            await dangerTab.click();
            await expect(page).toHaveURL(/\/settings\/danger$/);
            await expect(dangerTab).toHaveClass(/bg-danger-soft/);
            expect(
                await actionContrast(dangerTab),
                `${theme} danger tab`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await borderContrast(dangerTab),
                `${theme} danger tab border`,
            ).toBeGreaterThanOrEqual(3);
        });

        test("chat header menu states remain legible", async ({ page }) => {
            await useTheme(page, theme);
            await login(page, "alice@e2e.com", "senha123");

            const trigger = page
                .locator(
                    'button[aria-haspopup="menu"]:not([aria-label^="Conversation actions"])',
                )
                .first();
            await expect(trigger).toBeVisible({ timeout: 10_000 });
            await trigger.click();
            await expect(trigger).toHaveAttribute("aria-expanded", "true");

            const search = page.getByRole("menuitem", {
                name: "Search messages",
                exact: true,
            });
            await expect(search).toBeVisible();
            expect(
                await actionContrast(trigger),
                `${theme} selected menu trigger`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await actionContrast(search),
                `${theme} menu item`,
            ).toBeGreaterThanOrEqual(4.5);
            await search.hover();
            expect(
                await actionContrast(search),
                `${theme} menu item hover`,
            ).toBeGreaterThanOrEqual(4.5);

            const clear = page.getByRole("menuitem", {
                name: "Clear conversation",
                exact: true,
            });
            expect(
                await actionContrast(clear),
                `${theme} destructive menu item`,
            ).toBeGreaterThanOrEqual(4.5);
            await clear.hover();
            expect(
                await actionContrast(clear),
                `${theme} destructive menu item hover`,
            ).toBeGreaterThanOrEqual(4.5);

            await search.click();
            await expect(trigger).toHaveAttribute("aria-expanded", "false");
            await trigger.click();
            const selectedSearch = page.getByRole("menuitem", {
                name: "Search messages",
                exact: true,
            });
            await expect(selectedSearch).toBeVisible();
            await expect(selectedSearch).toHaveClass(/bg-primary-soft/);
            expect(
                await actionContrast(selectedSearch),
                `${theme} selected menu item`,
            ).toBeGreaterThanOrEqual(4.5);
        });

        test("suggested users controls remain legible and reachable", async ({
            page,
        }) => {
            await useTheme(page, theme);
            await useSuggestedUserFixture(page);

            await login(page, "alice@e2e.com", "senha123");
            await expect(page.getByText("Ana Suggestion")).toBeVisible({
                timeout: 10_000,
            });

            const chat = page
                .getByRole("button", { name: "Chat", exact: true })
                .first();
            const profile = page.getByRole("button", {
                name: "View Ana Suggestion's profile",
                exact: true,
            });
            await expect(chat).toBeVisible();
            await expect(profile).toBeVisible();

            expect(
                await actionContrast(chat),
                `${theme} suggested chat action`,
            ).toBeGreaterThanOrEqual(4.5);
            await chat.hover();
            expect(
                await actionContrast(chat),
                `${theme} suggested chat action hover`,
            ).toBeGreaterThanOrEqual(4.5);

            expect(
                await actionContrast(profile),
                `${theme} suggested profile action`,
            ).toBeGreaterThanOrEqual(4.5);
            await profile.hover();
            expect(
                await actionContrast(profile),
                `${theme} suggested profile action hover`,
            ).toBeGreaterThanOrEqual(4.5);

            const offline = page.locator("p.text-presence-offline").first();
            await expect(offline).toBeVisible();
            expect(
                await actionContrast(offline),
                `${theme} suggested offline presence`,
            ).toBeGreaterThanOrEqual(4.5);

            for (const button of [chat, profile]) {
                const box = await button.boundingBox();
                expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
                expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
            }
        });

        test("mobile settings and suggested users remain legible", async ({
            page,
        }) => {
            await page.setViewportSize({ width: 390, height: 844 });
            await useTheme(page, theme);
            await usePendingEmailUser(page);
            await useSuggestedUserFixture(page);

            await login(page, "alice@e2e.com", "senha123");
            await expect(page.getByText("Ana Suggestion")).toBeVisible({
                timeout: 10_000,
            });

            const chat = page
                .getByRole("button", { name: "Chat", exact: true })
                .first();
            const profile = page.getByRole("button", {
                name: "View Ana Suggestion's profile",
                exact: true,
            });
            await expect(chat).toBeVisible();
            await expect(profile).toBeVisible();
            expect(
                await actionContrast(chat),
                `${theme} mobile suggested chat action`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await actionContrast(profile),
                `${theme} mobile suggested profile action`,
            ).toBeGreaterThanOrEqual(4.5);

            for (const button of [chat, profile]) {
                const box = await button.boundingBox();
                expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
                expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
            }

            await page
                .getByRole("link", { name: "Profile", exact: true })
                .click();
            await expect(page).toHaveURL(/\/profile$/);
            await page
                .getByRole("link", { name: "Settings", exact: true })
                .click();
            await expect(page).toHaveURL(/\/settings$/);
            await expect(
                page.getByRole("heading", { level: 1, name: "Settings" }),
            ).toBeVisible();

            await page.getByRole("link", { name: /^Account/ }).click();
            await expect(page).toHaveURL(/\/settings\/account$/);

            const warning = page.locator(".bg-warning-surface");
            await expect(warning).toBeVisible();
            expect(
                await actionContrast(warning),
                `${theme} mobile settings warning`,
            ).toBeGreaterThanOrEqual(4.5);

            const backToSettings = page.getByRole("link", {
                name: "Back to settings",
            });
            await expect(backToSettings).toBeVisible();
            await expect(backToSettings).toHaveClass(/min-h-11/);

            const save = page.getByRole("button", {
                name: "Save changes",
                exact: true,
            });
            await expect(save).toBeVisible();
            expect(
                await actionContrast(save),
                `${theme} mobile settings save`,
            ).toBeGreaterThanOrEqual(4.5);
        });

        test("top-level and in-shell not-found actions remain legible", async ({
            page,
        }) => {
            await useTheme(page, theme);
            await page.goto("/this-does-not-exist");
            await expect(page.locator("html")).toHaveAttribute(
                "data-theme",
                theme,
            );
            await expect(
                page.getByRole("heading", {
                    level: 1,
                    name: "This page doesn't exist",
                }),
            ).toBeVisible();

            const home = page.getByRole("link", {
                name: "Back to home",
                exact: true,
            });
            const signIn = page.getByRole("link", {
                name: "Sign in",
                exact: true,
            });
            expect(
                await actionContrast(home),
                `${theme} top-level 404 primary action`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await actionContrast(signIn),
                `${theme} top-level 404 secondary action`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await borderContrast(signIn),
                `${theme} top-level 404 secondary border`,
            ).toBeGreaterThanOrEqual(3);
            const focus = await focusOutlineContrast(page, home);
            expect(focus.focusVisible, `${theme} 404 focus-visible`).toBe(true);
            expect(focus.style, `${theme} 404 focus outline style`).not.toBe(
                "none",
            );
            expect(
                focus.width,
                `${theme} 404 focus outline width`,
            ).toBeGreaterThanOrEqual(2);
            expect(
                focus.ratio,
                `${theme} 404 focus outline contrast`,
            ).toBeGreaterThanOrEqual(3);

            await login(page, "alice@e2e.com", "senha123");
            await page.goto("/settings/not-a-section");
            await expect(
                page.getByRole("heading", {
                    level: 1,
                    name: "This page doesn't exist",
                }),
            ).toBeVisible();
            const chat = page.getByRole("link", {
                name: "Go to chat",
                exact: true,
            });
            const discover = page.getByRole("link", {
                name: "Discover people",
                exact: true,
            });
            expect(
                await actionContrast(chat),
                `${theme} in-shell 404 primary action`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await actionContrast(discover),
                `${theme} in-shell 404 secondary action`,
            ).toBeGreaterThanOrEqual(4.5);
            expect(
                await borderContrast(discover),
                `${theme} in-shell 404 secondary border`,
            ).toBeGreaterThanOrEqual(3);
        });
    });
}

test.describe("theme preference", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    async function rootColorScheme(page: Page) {
        return page.evaluate(
            () => document.documentElement.style.colorScheme,
        );
    }

    async function storedTheme(page: Page) {
        return page.evaluate(() =>
            window.localStorage.getItem("convo-talk-theme"),
        );
    }

    test("missing storage boots in System and follows OS changes live without writing", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (error) => pageErrors.push(error.message));

        await page.emulateMedia({ colorScheme: "dark" });
        await login(page, "alice@e2e.com", "senha123");

        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "dark",
        );
        expect(await rootColorScheme(page)).toBe("dark");
        expect(await storedTheme(page)).toBeNull();

        await page.goto("/settings/appearance");
        await expect(
            page.getByRole("heading", { level: 1, name: "Appearance" }),
        ).toBeVisible();

        const group = page.getByRole("group", { name: "Theme" });
        await expect(
            page.getByRole("radio", { name: "System", exact: true }),
        ).toBeChecked();
        await expect(page.getByRole("radio", { name: "Light", exact: true })).not.toBeChecked();
        await expect(page.getByRole("radio", { name: "Dark", exact: true })).not.toBeChecked();
        await expect(group).toHaveAccessibleDescription(
            "Following your device — currently Dark.",
        );

        await page.emulateMedia({ colorScheme: "light" });
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        await expect.poll(() => rootColorScheme(page)).toBe("light");
        await expect(group).toHaveAccessibleDescription(
            "Following your device — currently Light.",
        );
        expect(await storedTheme(page)).toBeNull();

        expect(pageErrors).toEqual([]);
    });

    test("legacy explicit preferences stay explicit and ignore OS changes", async ({
        page,
    }) => {
        await page.addInitScript(() => {
            window.localStorage.setItem("convo-talk-theme", "light");
        });
        await page.emulateMedia({ colorScheme: "dark" });
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/settings/appearance");

        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        await expect(
            page.getByRole("radio", { name: "Light", exact: true }),
        ).toBeChecked();
        await page.emulateMedia({ colorScheme: "light" });
        await page.emulateMedia({ colorScheme: "dark" });
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        expect(await rootColorScheme(page)).toBe("light");
    });

    test("explicit selections persist, ignore later OS changes, and survive reload", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (error) => pageErrors.push(error.message));

        await page.emulateMedia({ colorScheme: "dark" });
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/settings/appearance");
        await expect(
            page.getByRole("heading", { level: 1, name: "Appearance" }),
        ).toBeVisible();

        const historyBefore = await page.evaluate(() => window.history.length);
        const light = page.getByRole("radio", { name: "Light", exact: true });
        const dark = page.getByRole("radio", { name: "Dark", exact: true });
        const system = page.getByRole("radio", {
            name: "System",
            exact: true,
        });

        await light.check();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        expect(await rootColorScheme(page)).toBe("light");
        expect(await storedTheme(page)).toBe("light");
        expect(await page.evaluate(() => window.history.length)).toBe(
            historyBefore,
        );
        await page.emulateMedia({ colorScheme: "light" });
        await page.emulateMedia({ colorScheme: "dark" });
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        expect(await page.evaluate(() => window.history.length)).toBe(
            historyBefore,
        );

        await page.reload();
        await expect(
            page.getByRole("heading", { level: 1, name: "Appearance" }),
        ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        await expect(light).toBeChecked();
        expect(await storedTheme(page)).toBe("light");

        const historyBeforeDark = await page.evaluate(
            () => window.history.length,
        );
        await dark.check();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "dark",
        );
        expect(await rootColorScheme(page)).toBe("dark");
        expect(await storedTheme(page)).toBe("dark");
        expect(await page.evaluate(() => window.history.length)).toBe(
            historyBeforeDark,
        );
        await page.emulateMedia({ colorScheme: "dark" });
        await page.emulateMedia({ colorScheme: "light" });
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "dark",
        );

        await page.reload();
        await expect(
            page.getByRole("heading", { level: 1, name: "Appearance" }),
        ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "dark",
        );
        await expect(dark).toBeChecked();

        const historyBeforeSystem = await page.evaluate(
            () => window.history.length,
        );
        await system.check();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        expect(await storedTheme(page)).toBe("system");
        expect(await page.evaluate(() => window.history.length)).toBe(
            historyBeforeSystem,
        );
        await page.emulateMedia({ colorScheme: "dark" });
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "dark",
        );
        expect(await rootColorScheme(page)).toBe("dark");
        expect(await storedTheme(page)).toBe("system");

        await page.reload();
        await expect(
            page.getByRole("heading", { level: 1, name: "Appearance" }),
        ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "dark",
        );
        await expect(system).toBeChecked();

        expect(pageErrors).toEqual([]);
    });

    test("a failed storage write keeps the session choice and shows a warning", async ({
        page,
    }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (error) => pageErrors.push(error.message));

        await page.emulateMedia({ colorScheme: "dark" });
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/settings/appearance");
        await expect(
            page.getByRole("heading", { level: 1, name: "Appearance" }),
        ).toBeVisible();

        await page.evaluate(() => {
            const originalSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function setItem(key, value) {
                if (key === "convo-talk-theme") {
                    throw new DOMException(
                        "Theme storage blocked",
                        "QuotaExceededError",
                    );
                }
                return originalSetItem.call(this, key, value);
            };
        });

        await page.getByRole("radio", { name: "Light", exact: true }).check();
        await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            "light",
        );
        expect(await rootColorScheme(page)).toBe("light");
        expect(await storedTheme(page)).toBeNull();

        const warning = page.getByRole("alert");
        await expect(warning).toBeVisible();
        await expect(warning).toContainText(
            "could not be saved on this device",
        );
        expect(
            await actionContrast(warning),
            "theme persistence warning",
        ).toBeGreaterThanOrEqual(4.5);

        expect(pageErrors).toEqual([]);
    });
});
