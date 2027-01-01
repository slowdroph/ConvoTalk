import { test, expect, type Page } from "@playwright/test";
import { apiDeleteRoom, apiLogin, login } from "../helpers";

function statusWithText(page: Page, text: string) {
    return page.locator('[role="status"]').filter({ hasText: text });
}

test.describe("ConvoTalk E2E — discover and groups", () => {
    test("shows distinct People/Group headings and People card action hierarchy", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");

        let createdDirectRoomId: string | null = null;
        try {
            await page.goto("/discover?q=Bob");
            await expect(
                page.getByRole("heading", { level: 1, name: "Discover people" }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(page).toHaveTitle("Discover people | ConvoTalk");

            const bob = page
                .locator("article")
                .filter({ hasText: "Bob E2E" })
                .first();
            await expect(bob).toBeVisible({ timeout: 10_000 });

            const profileLink = bob.getByRole("link", {
                name: "View Bob E2E's profile",
            });
            const chat = bob.getByRole("button", {
                name: "Chat",
                exact: true,
            });
            const friendship = bob.getByRole("button", {
                name: "Remove friend",
                exact: true,
            });

            await expect(profileLink).toBeVisible();
            await expect(chat).toBeVisible();
            await expect(friendship).toBeVisible();
            await expect(
                bob.getByText("View profile", { exact: true }),
            ).toHaveCount(0);
            await expect(bob.locator("a button, button a")).toHaveCount(0);

            await chat.click();
            await expect(page).toHaveURL(/\/chat\/[^/]+$/, {
                timeout: 10_000,
            });
            createdDirectRoomId = page.url().split("/").pop() ?? null;

            await page.goBack();
            await expect(page).toHaveURL(/\/discover\?q=Bob$/);
            await expect(page.getByLabel("Search people")).toHaveValue("Bob");
            await expect(bob).toBeVisible({ timeout: 10_000 });

            await page.goto("/discover/groups");
            await expect(
                page.getByRole("heading", { level: 1, name: "Discover groups" }),
            ).toBeVisible({ timeout: 10_000 });
            await expect(page).toHaveTitle("Discover groups | ConvoTalk");
        } finally {
            if (createdDirectRoomId) {
                for (const email of ["alice@e2e.com", "bob@e2e.com"]) {
                    try {
                        const session = await apiLogin(email, "senha123");
                        await apiDeleteRoom(session.token, createdDirectRoomId);
                    } catch {
                        // Best-effort cleanup keeps later specs isolated.
                    }
                }
            }
        }
    });

    test("shows filtered and unfiltered People empty states with the allowed action", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.route(/\/api\/users\/discover(\?.*)?$/, async (route) => {
            const url = new URL(route.request().url());
            const filtered =
                url.searchParams.has("country") ||
                url.searchParams.has("city") ||
                url.searchParams.has("languages") ||
                url.searchParams.has("interests") ||
                url.searchParams.has("activeWithin");
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    mode: filtered ? "results" : "suggested",
                    page: 1,
                    hasMore: false,
                    users: [],
                }),
            });
        });

        await page.goto("/discover");
        await expect(page.getByText("No suggestions yet")).toBeVisible({
            timeout: 10_000,
        });
        const suggested = statusWithText(page, "No suggestions yet");
        await expect(
            suggested.getByRole("link", { name: "Explore groups" }),
        ).toHaveAttribute("href", "/discover/groups");
        await expect(suggested.getByRole("button")).toHaveCount(0);

        await page.goto("/discover?country=BR");
        await expect(page.getByText("No users found")).toBeVisible({
            timeout: 10_000,
        });
        const filtered = statusWithText(page, "No users found");
        await expect(
            filtered.getByRole("button", { name: "Clear filters" }),
        ).toBeVisible();
        await expect(
            filtered.getByRole("link", { name: "Explore groups" }),
        ).toHaveCount(0);

        await filtered
            .getByRole("button", { name: "Clear filters" })
            .click();
        await expect(page).toHaveURL(/\/discover$/);
        await expect(
            statusWithText(page, "No suggestions yet").getByRole("link", {
                name: "Explore groups",
            }),
        ).toBeVisible();
    });

    test("creates a group from the unfiltered Groups empty state", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");

        let createdGroupId: string | null = null;
        try {
            await page.goto("/discover/groups");
            await expect(
                page.getByRole("heading", { level: 1, name: "Discover groups" }),
            ).toBeVisible({ timeout: 10_000 });

            const empty = statusWithText(page, "No public groups yet");
            await expect(empty).toBeVisible({ timeout: 10_000 });
            await expect(empty.getByRole("button")).toHaveCount(1);
            await expect(
                empty.getByRole("link", { name: "Discover people" }),
            ).toHaveAttribute("href", "/discover");
            await expect(
                empty.getByRole("button", { name: "Clear filters" }),
            ).toHaveCount(0);

            const createTrigger = empty.getByRole("button", {
                name: "Create group",
            });
            await createTrigger.click();

            const dialog = page.getByRole("dialog", { name: "Create group" });
            await expect(dialog).toBeVisible();
            await dialog.getByRole("button", { name: "Cancel" }).click();
            await expect(dialog).toBeHidden();
            await expect(createTrigger).toBeFocused();

            await createTrigger.click();
            await expect(dialog).toBeVisible();
            const groupName = `Equipe E2E ${Date.now()}`;
            await dialog.getByLabel("Group name").fill(groupName);
            await dialog.getByRole("button", { name: "Create group" }).click();

            await expect(page).toHaveURL(/\/chat\/[^/]+$/, {
                timeout: 10_000,
            });
            createdGroupId = page.url().split("/").pop() ?? null;
            await expect(
                page.getByRole("listitem").filter({ hasText: groupName }).first(),
            ).toBeVisible({ timeout: 10_000 });

            await page.goBack();
            await expect(page).toHaveURL(/\/discover\/groups$/);
        } finally {
            if (createdGroupId) {
                try {
                    const session = await apiLogin("alice@e2e.com", "senha123");
                    await apiDeleteRoom(session.token, createdGroupId);
                } catch {
                    // Best-effort cleanup keeps later specs isolated.
                }
            }
        }
    });

    test("shows only Clear filters for a filtered Groups empty state", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.route(/\/api\/rooms\/public(\?.*)?$/, async (route) => {
            const url = new URL(route.request().url());
            const filtered =
                url.searchParams.has("q") ||
                url.searchParams.has("interests") ||
                url.searchParams.has("activeWithin");
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    mode: filtered ? "results" : "suggested",
                    page: 1,
                    hasMore: false,
                    groups: [],
                }),
            });
        });

        await page.goto("/discover/groups?interests=programming");
        await expect(page.getByText("No groups found")).toBeVisible({
            timeout: 10_000,
        });
        const filtered = statusWithText(page, "No groups found");
        await expect(
            filtered.getByRole("button", { name: "Clear filters" }),
        ).toBeVisible();
        await expect(filtered.getByRole("button")).toHaveCount(1);
        await expect(
            filtered.getByRole("link", { name: "Discover people" }),
        ).toHaveCount(0);
        await expect(
            filtered.getByRole("button", { name: "Create group" }),
        ).toHaveCount(0);

        await filtered
            .getByRole("button", { name: "Clear filters" })
            .click();
        await expect(page).toHaveURL(/\/discover\/groups$/);
        const unfiltered = statusWithText(page, "No public groups yet");
        await expect(
            unfiltered.getByRole("button", { name: "Create group" }),
        ).toBeVisible();
        await expect(
            unfiltered.getByRole("link", { name: "Discover people" }),
        ).toBeVisible();
    });
});
