import { test, expect } from "@playwright/test";

async function login(page, email: string, password: string) {
    await page.goto("/login");
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/chat/, { timeout: 10_000 });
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

        // Alice encontra Carol em Descobrir e envia o pedido.
        await page.goto("/discover");
        const carolCard = page.locator("article", { hasText: "Carol E2E" });
        await expect(carolCard).toBeVisible({ timeout: 10_000 });
        await carolCard.getByRole("button", { name: "Add friend" }).click();
        await expect(
            carolCard.getByRole("button", { name: "Cancel request" }),
        ).toBeVisible({ timeout: 10_000 });

        // Carol entra em outra sessão e aceita o pedido.
        const carolContext = await browser.newContext();
        const carolPage = await carolContext.newPage();
        await login(carolPage, "carol@e2e.com", "senha123");
        await carolPage.goto("/friends");
        await carolPage.getByRole("tab", { name: /Incoming/ }).click();
        await carolPage
            .locator("article", { hasText: "Alice E2E" })
            .getByRole("button", { name: "Accept" })
            .click();
        await carolPage.getByRole("tab", { name: /Friends/ }).click();
        await expect(
            carolPage.getByText("Alice E2E", { exact: true }).first(),
        ).toBeVisible({ timeout: 10_000 });

        await carolContext.close();
    });
});