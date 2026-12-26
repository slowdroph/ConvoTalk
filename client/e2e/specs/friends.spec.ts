import { test, expect, type Page } from "@playwright/test";
import { login } from "../helpers";

function carolCard(page: Page) {
    return page.locator("article", { hasText: "Carol E2E" });
}

async function resetCarolFriendship(page: Page) {
    const card = carolCard(page);
    await expect(card).toBeVisible({ timeout: 10_000 });

    const add = card.getByRole("button", { name: "Add friend" });
    const cancel = card.getByRole("button", { name: "Cancel request" });
    const remove = card.getByRole("button", { name: "Remove" });
    await expect(add.or(cancel).or(remove)).toBeVisible({ timeout: 10_000 });

    if (await remove.isVisible()) {
        await remove.click();
        await expect(add).toBeVisible({ timeout: 10_000 });
    } else if (await cancel.isVisible()) {
        await cancel.click();
        await expect(add).toBeVisible({ timeout: 10_000 });
    }

    await expect(add).toBeVisible({ timeout: 10_000 });
}

test.describe("ConvoTalk E2E — friendships", () => {
    test("lists an accepted friend and opens the profile", async ({ page }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/friends");

        await expect(page.getByText("Bob E2E")).toBeVisible({
            timeout: 10_000,
        });

        await page.getByRole("link", { name: /Bob E2E/i }).click();
        await expect(page).toHaveURL(/\/profile\//);
    });

    test("sends a request and accepts it on another device", async ({
        page,
        browser,
    }) => {
        await login(page, "alice@e2e.com", "senha123");

        await page.goto("/discover");
        await resetCarolFriendship(page);
        const card = carolCard(page);
        await card.getByRole("button", { name: "Add friend" }).click();
        await expect(
            card.getByRole("button", { name: "Cancel request" }),
        ).toBeVisible({ timeout: 10_000 });

        const carolContext = await browser.newContext();
        const carolPage = await carolContext.newPage();
        try {
            await login(carolPage, "carol@e2e.com", "senha123");
            await carolPage.goto("/friends");
            await carolPage.getByRole("tab", { name: /Incoming/ }).click();

            const requestCard = carolPage.locator("article", {
                hasText: "Alice E2E",
            });
            await expect(requestCard).toBeVisible({ timeout: 10_000 });
            await requestCard.getByRole("button", { name: "Accept" }).click();

            await carolPage.getByRole("tab", { name: /Friends/ }).click();
            await expect(
                carolPage.getByRole("link", {
                    name: /Alice E2E's profile/i,
                }),
            ).toBeVisible({ timeout: 10_000 });
        } finally {
            await carolContext.close();
        }
    });
});
