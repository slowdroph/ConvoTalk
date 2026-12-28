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
            "/login?mode=register",
            "/forgot-password",
            "/reset-password",
            "/verify-email",
            "/confirm-email-change",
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

        for (const route of ["/discover", "/friends", "/profile", "/settings"]) {
            await page.goto(route);
            await page.locator("#main-content").waitFor({ timeout: 10_000 });
            await page.waitForTimeout(800);

            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `${route} has touch targets below 44px`,
            ).toEqual([]);
        }

        for (const tab of [
            "Appearance",
            "Language",
            "Notifications",
            "Security & Access",
            "Danger Zone",
        ]) {
            await page
                .getByRole("button", { name: tab, exact: true })
                .click();
            await page.waitForTimeout(300);
            const offenders = await findSmallTargets(page);
            expect(
                offenders,
                `settings tab ${tab} has touch targets below 44px`,
            ).toEqual([]);
        }
    });
});
