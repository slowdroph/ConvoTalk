import { expect, type Page } from "@playwright/test";

export async function submitLogin(
    page: Page,
    email: string,
    password: string,
) {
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
