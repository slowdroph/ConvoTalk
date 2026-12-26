import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import i18n from "../../i18n";
import type { LanguageCode } from "@shared/i18n";
import LoginPage from "../../pages/LoginPage";
import ForgotPasswordPage from "../../pages/ForgotPasswordPage";

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ login: vi.fn(), user: null, loading: false }),
}));

vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => null,
}));

const LANGUAGES: LanguageCode[] = ["pt-BR", "en", "es", "fr"];

function localizedPath(
    language: LanguageCode,
    path: "/login" | "/forgot-password",
) {
    const prefix =
        language === "pt-BR" ? "/pt-br" : language === "en" ? "" : `/${language}`;
    return `${prefix}${path}`;
}

function renderAt(node: ReactNode, path: string) {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
        </HelmetProvider>,
    );
}

afterEach(() => {
    cleanup();
});

describe("auth links keep the current locale", () => {
    it.each(LANGUAGES)(
        "%s: forgot-password link targets the localized recovery route",
        async (language) => {
            await i18n.changeLanguage(language);
            const label = i18n.getFixedT(language, "auth")("login.forgotPassword");
            renderAt(<LoginPage />, localizedPath(language, "/login"));
            expect(screen.getByRole("link", { name: label })).toHaveAttribute(
                "href",
                localizedPath(language, "/forgot-password"),
            );
        },
    );

    it.each(LANGUAGES)(
        "%s: back-to-login link targets the localized login",
        async (language) => {
            await i18n.changeLanguage(language);
            const label = i18n.getFixedT(language, "auth")("forgot.backToLogin");
            renderAt(
                <ForgotPasswordPage />,
                localizedPath(language, "/forgot-password"),
            );
            expect(screen.getByRole("link", { name: label })).toHaveAttribute(
                "href",
                localizedPath(language, "/login"),
            );
        },
    );
});
