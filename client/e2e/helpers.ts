import { expect, type Page } from "@playwright/test";

let clientSequence = 0;
const clientBucket = Math.floor(Math.random() * 200) + 1;

function nextClientIp() {
    clientSequence += 1;
    return `10.${clientBucket}.${Math.floor(clientSequence / 250)}.${(clientSequence % 250) + 1}`;
}

export async function submitLogin(
    page: Page,
    email: string,
    password: string,
) {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": nextClientIp() });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
}

export async function login(page: Page, email: string, password: string) {
    await submitLogin(page, email, password);
    await expect(page).toHaveURL(/\/chat/, { timeout: 10_000 });
}

export function roomButton(page: Page) {
    return page
        .getByRole("listitem")
        .getByRole("button", { name: /Sala E2E/i });
}
