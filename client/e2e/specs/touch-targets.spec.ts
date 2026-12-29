import { test, expect, type Page } from "@playwright/test";
import { login } from "../helpers";

interface Offender {
    tag: string;
    label: string;
    width: number;
    height: number;
    className: string;
}

async function findSmallTargets(page: Page): Promise<Offender[]> {
    return page.evaluate(() => {
        const selector = [
            "button",
            "a[href]",
            'input:not([type="hidden"]):not([type="file"])',
            "select",
            "textarea",
            '[role="button"]',
            '[role="switch"]',
            '[role="tab"]',
            '[role="option"]',
        ].join(",");
        const results: Array<{
            tag: string;
            label: string;
            width: number;
            height: number;
            className: string;
        }> = [];

        for (const node of Array.from(document.querySelectorAll(selector))) {
            if (!(node instanceof HTMLElement)) continue;
            if (
                node.closest("[inert]") ||
                node.closest('[aria-hidden="true"]') ||
                node.classList.contains("sr-only")
            ) {
                continue;
            }
            const style = window.getComputedStyle(node);
            if (
                style.display === "none" ||
                style.visibility === "hidden" ||
                style.opacity === "0"
            ) {
                continue;
            }
            const rect = node.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (rect.width < 44 || rect.height < 44) {
                results.push({
                    tag: node.tagName,
                    label: (
                        node.getAttribute("aria-label") ||
                        node.textContent ||
                        node.getAttribute("placeholder") ||
                        ""
                    )
                        .trim()
                        .slice(0, 60),
                    width: Math.round(rect.width),
                    height: Math.round(rect.height),
                    className: node.className.toString().slice(0, 100),
                });
            }
        }
        return results;
    });
}

test.describe("mobile touch targets", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test("audited auth routes keep interactive targets at least 44px", async ({
        page,
    }) => {
        for (const route of [
            "/login",
            "/register",
            "/forgot-password",
            "/reset-password",
            "/verify-email",
            "/confirm-email-change",
            "/this-does-not-exist",
            "/es/esta-pagina-no-existe",
        ]) {
            await page.goto(route);
            await page.locator("main").first().waitFor({ timeout: 10_000 });
            await page.waitForTimeout(800);

            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `${route} has touch targets below 44px`,
            ).toEqual([]);
        }
    });

    test("audited app routes keep interactive targets at least 44px", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");

        for (const route of [
            "/discover",
            "/discover/groups",
            "/friends",
            "/profile",
            "/profile/edit",
            "/settings",
            "/settings/not-a-section",
        ]) {
            await page.goto(route);
            await page.locator("#main-content").waitFor({ timeout: 10_000 });
            await page.waitForTimeout(800);

            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `${route} has touch targets below 44px`,
            ).toEqual([]);
        }

        for (const section of [
            "account",
            "security",
            "sessions",
            "appearance",
            "language",
            "notifications",
            "blocked",
            "danger",
        ]) {
            await page.goto(`/settings/${section}`);
            await page.locator("#main-content").waitFor({ timeout: 10_000 });
            await page.waitForTimeout(300);
            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `settings section ${section} has touch targets below 44px`,
            ).toEqual([]);
        }
    });

    test("tablet core flows keep interactive targets at least 44px", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 768, height: 1024 });
        await login(page, "alice@e2e.com", "senha123");

        for (const route of [
            "/discover",
            "/discover/groups",
            "/friends",
            "/profile",
            "/profile/edit",
            "/settings",
            "/settings/not-a-section",
        ]) {
            await page.goto(route);
            await page.locator("#main-content").waitFor({ timeout: 10_000 });
            await page.waitForTimeout(300);

            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `${route} at 768px has touch targets below 44px`,
            ).toEqual([]);
        }
    });

    test("desktop core flows keep interactive targets at least 44px", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await login(page, "alice@e2e.com", "senha123");

        for (const route of [
            "/discover",
            "/discover/groups",
            "/friends",
            "/profile",
            "/profile/edit",
            "/settings",
            "/settings/appearance",
            "/settings/not-a-section",
        ]) {
            await page.goto(route);
            await page.locator("#main-content").waitFor({ timeout: 10_000 });
            await page.waitForTimeout(300);

            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `${route} at 1440px has touch targets below 44px`,
            ).toEqual([]);
        }
    });

    test("appearance theme radios expose full-row 44px targets", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/settings/appearance");
        await page.locator("#main-content").waitFor({ timeout: 10_000 });

        const radios = page.locator('input[name="theme-preference"]');
        await expect(radios).toHaveCount(3);

        for (const name of ["System", "Light", "Dark"]) {
            const radio = page.getByRole("radio", { name, exact: true });
            await expect(radio).toBeVisible();
            const box = await radio.evaluate((input) => {
                const label = input.closest("label");
                if (!label) return null;
                const rect = label.getBoundingClientRect();
                return { width: rect.width, height: rect.height };
            });
            expect(box, `${name} radio label box`).not.toBeNull();
            expect(box?.width ?? 0, `${name} radio width`).toBeGreaterThanOrEqual(
                44,
            );
            expect(
                box?.height ?? 0,
                `${name} radio height`,
            ).toBeGreaterThanOrEqual(44);
        }
    });
});
