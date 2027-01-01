import { test, expect } from "@playwright/test";
import { login } from "../helpers";

test.describe("tablet chat layout", () => {
    test.use({ viewport: { width: 768, height: 1024 } });

    test("uses a single-pane chat with an accessible off-canvas conversation drawer", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");

        const messageInput = page.getByLabel("Write a message");
        await expect(messageInput).toBeVisible({ timeout: 10_000 });

        await expect(page.locator("[data-bottom-nav]")).toBeVisible();
        const sidebar = page.locator(
            'aside[aria-label="Conversation list"]',
        );
        await expect(sidebar).toBeHidden();

        const inputBox = await messageInput.boundingBox();
        expect(inputBox?.width ?? 0).toBeGreaterThan(400);

        const openDrawer = page.getByRole("button", {
            name: "Open conversation list",
        });
        await expect(openDrawer).toBeVisible();
        await openDrawer.click();

        const drawer = page.getByRole("dialog", {
            name: "Conversation list",
        });
        await expect(drawer).toBeVisible();
        await expect(
            drawer.getByRole("button", { name: "Close conversation list" }),
        ).toBeFocused();
        await expect(
            drawer
                .getByRole("listitem")
                .locator('button:not([aria-haspopup="menu"])')
                .filter({ hasText: /Sala E2E/i }),
        ).toBeVisible();

        await page.keyboard.press("Escape");
        await expect(drawer).toBeHidden();
        await expect(openDrawer).toBeFocused();
        await expect(sidebar).toBeHidden();
    });
});
