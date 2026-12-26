import { test, expect } from "@playwright/test";
import { login, roomButton, submitLogin } from "../helpers";

test.describe("ConvoTalk E2E", () => {
    test("login and open the conversation list", async ({ page }) => {
        await login(page, "alice@e2e.com", "senha123");

        await expect(roomButton(page)).toBeVisible({ timeout: 10_000 });
    });

    test("opens a conversation and sees persisted messages", async ({ page }) => {
        await login(page, "alice@e2e.com", "senha123");

        await roomButton(page).click({ timeout: 10_000 });
        await expect(
            page
                .getByLabel("Conversation messages")
                .getByText("Mensagem de boas-vindas E2E"),
        ).toBeVisible({ timeout: 10_000 });
    });

    test("sends a message in real time to another client and persists it", async ({
        page,
        browser,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await roomButton(page).click({ timeout: 10_000 });

        const bobContext = await browser.newContext();
        const bobPage = await bobContext.newPage();
        try {
            await login(bobPage, "bob@e2e.com", "senha123");
            await roomButton(bobPage).click({ timeout: 10_000 });

            const messageInput = page.getByLabel("Write a message");
            await expect(messageInput).toBeVisible({ timeout: 10_000 });

            const uniqueText = `mensagem-e2e-${Date.now()}`;
            await messageInput.fill(uniqueText);
            await page
                .getByRole("button", { name: "Send message" })
                .click();

            const bobMessages = bobPage.getByLabel("Conversation messages");
            await expect(
                bobMessages.getByText(uniqueText, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });

            await bobPage.reload();
            await expect(
                bobMessages.getByText(uniqueText, { exact: true }),
            ).toBeVisible({ timeout: 10_000 });
        } finally {
            await bobContext.close();
        }
    });

    test("login fails with invalid credentials", async ({ page }) => {
        await submitLogin(page, "alice@e2e.com", "senha-errada");
        await expect(
            page.getByText(/Invalid email or password\./i),
        ).toBeVisible({ timeout: 10_000 });
        await expect(page).not.toHaveURL(/\/chat/);
    });
});
