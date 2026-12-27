import { test, expect, type Page } from "@playwright/test";
import { login } from "../helpers";
import {
    actionContrast,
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
    await page.addInitScript((value) => {
        window.localStorage.setItem("convo-talk-theme", value);
    }, theme);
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
    });
}
