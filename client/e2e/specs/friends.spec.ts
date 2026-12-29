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
            const nav = carolPage.getByRole("navigation", {
                name: "Friendship sections",
            });
            await nav.getByRole("link", { name: /Incoming/ }).click();
            await expect(carolPage).toHaveURL(/\/friends\?tab=incoming$/);

            const requestCard = carolPage.locator("article", {
                hasText: "Alice E2E",
            });
            await expect(requestCard).toBeVisible({ timeout: 10_000 });
            await requestCard.getByRole("button", { name: "Accept" }).click();

            await nav.getByRole("link", { name: /Friends/ }).click();
            await expect(carolPage).toHaveURL(/\/friends$/);
            await expect(
                carolPage.getByRole("link", {
                    name: /Alice E2E's profile/i,
                }),
            ).toBeVisible({ timeout: 10_000 });
        } finally {
            await carolContext.close();
        }
    });

    test("keeps shareable query tabs, history, and one Find people CTA", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.goto("/friends");
        await expect(page.getByText("Bob E2E")).toBeVisible({
            timeout: 10_000,
        });
        await expect(page).toHaveTitle("Friends | ConvoTalk");

        const nav = page.getByRole("navigation", {
            name: "Friendship sections",
        });
        const friendsLink = nav.getByRole("link", { name: /Friends/ });
        const incomingLink = nav.getByRole("link", { name: /Incoming/ });
        const outgoingLink = nav.getByRole("link", { name: /Outgoing/ });

        await expect(friendsLink).toHaveAttribute("href", "/friends");
        await expect(friendsLink).toHaveAttribute("aria-current", "page");
        await expect(incomingLink).toHaveAttribute(
            "href",
            "/friends?tab=incoming",
        );
        await expect(outgoingLink).toHaveAttribute(
            "href",
            "/friends?tab=outgoing",
        );
        await expect(
            page.getByRole("link", { name: "Find people" }),
        ).toHaveCount(1);

        await incomingLink.click();
        await expect(page).toHaveURL(/\/friends\?tab=incoming$/);
        await expect(incomingLink).toHaveAttribute("aria-current", "page");
        await expect(friendsLink).not.toHaveAttribute("aria-current");
        await expect(
            page.getByRole("link", { name: "Find people" }),
        ).toHaveCount(1);

        await outgoingLink.click();
        await expect(page).toHaveURL(/\/friends\?tab=outgoing$/);
        await expect(outgoingLink).toHaveAttribute("aria-current", "page");

        await page.goBack();
        await expect(page).toHaveURL(/\/friends\?tab=incoming$/);
        await expect(incomingLink).toHaveAttribute("aria-current", "page");

        await page.goForward();
        await expect(page).toHaveURL(/\/friends\?tab=outgoing$/);
        await expect(outgoingLink).toHaveAttribute("aria-current", "page");

        await page.reload();
        await expect(page).toHaveURL(/\/friends\?tab=outgoing$/);
        await expect(outgoingLink).toHaveAttribute("aria-current", "page");

        await page.goto("/discover");
        await page.goto("/friends?tab=friends");
        await expect(page).toHaveURL(/\/friends$/);
        await expect(friendsLink).toHaveAttribute("aria-current", "page");

        await page.goto("/friends?tab=unknown");
        await expect(page).toHaveURL(/\/friends$/);
        await expect(friendsLink).toHaveAttribute("aria-current", "page");
    });

    test("keeps one Find people CTA in empty tabs without duplicate actions", async ({
        page,
    }) => {
        await login(page, "alice@e2e.com", "senha123");
        await page.route(/\/api\/friends(\?.*)?$/, async (route) => {
            if (route.request().method() !== "GET") {
                await route.continue();
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ friends: [], nextCursor: null }),
            });
        });
        await page.route(/\/api\/friends\/requests(\?.*)?$/, async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ requests: [] }),
            });
        });

        await page.goto("/friends");

        const expectEmptyTab = async (emptyCopy: string) => {
            const empty = page.getByText(emptyCopy);
            await expect(empty).toBeVisible({ timeout: 10_000 });
            const status = page
                .locator('[role="status"]')
                .filter({ hasText: emptyCopy });
            await expect(status.getByRole("button")).toHaveCount(0);
            const findPeople = page.getByRole("link", { name: "Find people" });
            await expect(findPeople).toHaveCount(1);
            await expect(findPeople).toHaveAttribute("href", "/discover");
        };

        const nav = page.getByRole("navigation", {
            name: "Friendship sections",
        });
        await expectEmptyTab("You have no friends yet.");
        await nav.getByRole("link", { name: /Incoming/ }).click();
        await expectEmptyTab("No incoming requests.");
        await nav.getByRole("link", { name: /Outgoing/ }).click();
        await expectEmptyTab("No outgoing requests.");
    });
});
