import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import AuthLayout from "../../components/Auth/AuthLayout";
import LoginPage from "../../pages/LoginPage";

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ login: vi.fn(), user: null, loading: false }),
}));

vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => <button type="button">Language</button>,
}));

const HARD_CODED_AUTH_COLOR =
    /(?:bg|text|border|ring|placeholder|from|to|via|shadow|outline)-(?:zinc|slate|emerald|green|noir|white)\b|bg-\[#|auth-dark|#[0-9a-fA-F]{3,8}\b/;

const AUTH_SURFACE_SOURCES = [
    "src/components/Auth/AuthLayout.tsx",
    "src/components/Auth/AuthTabs.tsx",
    "src/components/Auth/AuthSubmitButton.tsx",
    "src/components/Auth/LoginForm.tsx",
    "src/components/Auth/RegisterForm.tsx",
    "src/components/Auth/RegisterProgress.tsx",
    "src/components/Auth/PasswordVisibilityToggle.tsx",
    "src/components/Auth/authStyles.ts",
    "src/pages/LoginPage.tsx",
    "src/pages/ForgotPasswordPage.tsx",
    "src/pages/ResetPasswordPage.tsx",
    "src/pages/VerifyEmailPage.tsx",
    "src/pages/ConfirmEmailChangePage.tsx",
    "src/components/ui/TextField.tsx",
    "src/components/ui/ChatMockup.tsx",
    "src/components/ui/DateOfBirthInput.tsx",
    "src/components/ui/CityCombobox.tsx",
    "src/components/ui/OptionSearch.tsx",
    "src/components/ui/LanguageSelector.tsx",
    "src/components/ui/Select.tsx",
];

describe("auth surfaces", () => {
    it("renders the shared layout with theme tokens and no locked dark shell", () => {
        const { container } = render(
            <MemoryRouter>
                <AuthLayout>
                    <h1>Account</h1>
                </AuthLayout>
            </MemoryRouter>,
        );

        const shell = container.querySelector(".auth-shell");
        expect(shell).not.toBeNull();
        expect(shell).toHaveClass("bg-background", "text-on-surface");
        expect(container.querySelector(".auth-dark")).toBeNull();
        expect(screen.getByRole("heading", { name: "Account" })).toBeVisible();
    });

    it("themes the login screen and its fields with semantic tokens", () => {
        const { container } = render(
            <HelmetProvider>
                <MemoryRouter initialEntries={["/login"]}>
                    <LoginPage />
                </MemoryRouter>
            </HelmetProvider>,
        );

        expect(container.querySelector(".auth-shell")).not.toBeNull();
        expect(container.querySelector(".auth-dark")).toBeNull();

        const email = container.querySelector<HTMLInputElement>("#email");
        const password = container.querySelector<HTMLInputElement>("#password");
        expect(email).toHaveClass(
            "bg-surface-container-lowest",
            "text-on-surface",
            "placeholder:text-on-surface-variant",
        );
        expect(password).toHaveClass(
            "bg-surface-container-lowest",
            "text-on-surface",
            "placeholder:text-on-surface-variant",
        );
        expect(container.innerHTML).not.toMatch(
            /bg-\[#|text-white|placeholder-zinc|auth-dark/,
        );
    });

    it.each(AUTH_SURFACE_SOURCES)(
        "%s does not hard-code auth theme colors",
        (file) => {
            const source = readFileSync(
                resolve(process.cwd(), file),
                "utf8",
            );
            expect(source).not.toMatch(HARD_CODED_AUTH_COLOR);
        },
    );

    it("replaces the auth-dark CSS lock with a themed auth shell", () => {
        const css = readFileSync(
            resolve(process.cwd(), "src/index.css"),
            "utf8",
        );
        expect(css).not.toContain(".auth-dark");
        expect(css).toContain(".auth-shell");
        expect(css).toContain("color-mix(in srgb, var(--color-primary)");
    });
});
