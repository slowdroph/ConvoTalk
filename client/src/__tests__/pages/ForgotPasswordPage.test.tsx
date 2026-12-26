import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import i18n from "../../i18n";
import ForgotPasswordPage from "../../pages/ForgotPasswordPage";
import api from "../../services/api";

vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => null,
}));

vi.mock("../../services/api", () => ({
    default: { post: vi.fn() },
}));

function renderPage() {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={["/forgot-password"]}>
                <ForgotPasswordPage />
            </MemoryRouter>
        </HelmetProvider>,
    );
}

beforeEach(() => {
    vi.mocked(api.post).mockReset();
});

afterEach(() => {
    cleanup();
});

describe("ForgotPasswordPage", () => {
    it("renders the heading, labeled email field, submit action, and back link", () => {
        renderPage();

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
            /esqueceu sua senha/i,
        );
        expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
            /redefinir senha/i,
        );
        expect(screen.getByLabelText(/e-?mail/i)).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /enviar link de redefinição/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: /voltar para o login/i }),
        ).toHaveAttribute("href", "/login");
        expect(
            screen.getByText(/o link de redefinição expira em 60 minutos/i),
        ).toBeInTheDocument();
    });

    it("renders the shared footer with localized legal links", () => {
        renderPage();

        expect(
            screen.getByRole("link", { name: /privacidade/i }),
        ).toHaveAttribute("href", "/privacy");
        expect(screen.getByRole("link", { name: /termos/i })).toHaveAttribute(
            "href",
            "/terms",
        );
    });

    it("shows a busy state while the request is pending", async () => {
        const user = userEvent.setup();
        let resolvePost!: (value: unknown) => void;

        vi.mocked(api.post).mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolvePost = resolve as (value: unknown) => void;
                }) as ReturnType<typeof api.post>,
        );

        renderPage();
        await user.type(screen.getByLabelText(/e-?mail/i), "teste@example.com");
        await user.click(
            screen.getByRole("button", { name: /enviar link de redefinição/i }),
        );

        const loadingButton = await screen.findByRole("button", {
            name: /enviando/i,
        });
        expect(loadingButton).toBeDisabled();
        expect(loadingButton).toHaveAttribute("aria-busy", "true");

        resolvePost({ data: {} });
        expect(
            await screen.findByText(/se o email estiver cadastrado/i),
        ).toBeInTheDocument();
    });

    it("shows the generic success message and returns to the form with the email preserved", async () => {
        const user = userEvent.setup();
        vi.mocked(api.post).mockResolvedValueOnce({
            data: {},
        } as Awaited<ReturnType<typeof api.post>>);

        renderPage();
        await user.type(screen.getByLabelText(/e-?mail/i), "teste@example.com");
        await user.click(
            screen.getByRole("button", { name: /enviar link de redefinição/i }),
        );

        expect(
            await screen.findByText(/se o email estiver cadastrado/i),
        ).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /usar outro e-mail/i }));

        expect(screen.getByLabelText(/e-?mail/i)).toHaveValue("teste@example.com");
        expect(
            screen.getByRole("button", { name: /enviar link de redefinição/i }),
        ).toBeInTheDocument();
    });

    it("announces an error and marks the email as invalid", async () => {
        const user = userEvent.setup();
        vi.mocked(api.post).mockRejectedValueOnce("boom");

        renderPage();
        await user.type(screen.getByLabelText(/e-?mail/i), "teste@example.com");
        await user.click(
            screen.getByRole("button", { name: /enviar link de redefinição/i }),
        );

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent(/erro ao solicitar redefinição de senha/i);
        expect(screen.getByLabelText(/e-?mail/i)).toHaveAttribute(
            "aria-invalid",
            "true",
        );
    });

    it("keeps the page language consistent with the i18n instance", async () => {
        await i18n.changeLanguage("en");

        renderPage();

        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
            /forgot your password/i,
        );
        expect(
            screen.getByRole("button", { name: /send reset link/i }),
        ).toBeInTheDocument();
    });
});