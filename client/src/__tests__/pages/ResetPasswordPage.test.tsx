import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import ResetPasswordPage from "../../pages/ResetPasswordPage";
import api from "../../services/api";

vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => null,
}));

vi.mock("../../services/api", () => ({
    default: { post: vi.fn() },
}));

function renderPage(token: string | null = "test-token") {
    const path = token
        ? `/reset-password?token=${encodeURIComponent(token)}`
        : "/reset-password";

    return render(
        <MemoryRouter initialEntries={[path]}>
            <ResetPasswordPage />
        </MemoryRouter>,
    );
}

beforeEach(() => {
    vi.mocked(api.post).mockReset();
});

afterEach(() => {
    cleanup();
});

describe("ResetPasswordPage", () => {
    it("renders the heading, labeled password fields, submit action, and login link", () => {
        renderPage();

        expect(
            screen.getByRole("heading", { level: 1 }),
        ).toHaveTextContent(/crie uma nova senha/i);
        expect(screen.getByLabelText(/^Nova senha$/i)).toBeInTheDocument();
        expect(
            screen.getByLabelText(/^Confirmar nova senha$/i),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /redefinir senha/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: /voltar para o login/i }),
        ).toHaveAttribute("href", "/login");
        expect(
            screen.getByText(/o link de redefinição expira em 60 minutos/i),
        ).toBeInTheDocument();
    });

    it("shows a busy state while the request is pending and then succeeds", async () => {
        const user = userEvent.setup();
        let resolvePost!: (value: unknown) => void;

        vi.mocked(api.post).mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolvePost = resolve as (value: unknown) => void;
                }) as ReturnType<typeof api.post>,
        );

        renderPage();
        await user.type(screen.getByLabelText(/^Nova senha$/i), "senha12345");
        await user.type(
            screen.getByLabelText(/^Confirmar nova senha$/i),
            "senha12345",
        );
        await user.click(
            screen.getByRole("button", { name: /redefinir senha/i }),
        );

        const loadingButton = await screen.findByRole("button", {
            name: /redefinindo/i,
        });
        expect(loadingButton).toBeDisabled();
        expect(loadingButton).toHaveAttribute("aria-busy", "true");

        resolvePost({ data: {} });

        expect(
            await screen.findByText(/senha redefinida com sucesso/i),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: /ir para o login/i }),
        ).toHaveAttribute("href", "/login");
    });

    it("shows a mismatch error and marks both password fields as invalid", async () => {
        const user = userEvent.setup();

        renderPage();
        await user.type(screen.getByLabelText(/^Nova senha$/i), "senha12345");
        await user.type(
            screen.getByLabelText(/^Confirmar nova senha$/i),
            "outra12345",
        );
        await user.click(
            screen.getByRole("button", { name: /redefinir senha/i }),
        );

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent(/as senhas não coincidem/i);
        expect(screen.getByLabelText(/^Nova senha$/i)).toHaveAttribute(
            "aria-invalid",
            "true",
        );
        expect(
            screen.getByLabelText(/^Confirmar nova senha$/i),
        ).toHaveAttribute("aria-invalid", "true");
        expect(api.post).not.toHaveBeenCalled();
    });

    it("shows a request error without marking the password fields as invalid", async () => {
        const user = userEvent.setup();
        vi.mocked(api.post).mockRejectedValueOnce("boom");

        renderPage();
        await user.type(screen.getByLabelText(/^Nova senha$/i), "senha12345");
        await user.type(
            screen.getByLabelText(/^Confirmar nova senha$/i),
            "senha12345",
        );
        await user.click(
            screen.getByRole("button", { name: /redefinir senha/i }),
        );

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent(/erro ao redefinir a senha/i);
        expect(screen.getByLabelText(/^Nova senha$/i)).toHaveAttribute(
            "aria-invalid",
            "false",
        );
    });

    it("shows a missing-token error without calling the API", async () => {
        const user = userEvent.setup();

        renderPage(null);
        await user.type(screen.getByLabelText(/^Nova senha$/i), "senha12345");
        await user.type(
            screen.getByLabelText(/^Confirmar nova senha$/i),
            "senha12345",
        );
        await user.click(
            screen.getByRole("button", { name: /redefinir senha/i }),
        );

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent(/token de redefinição não encontrado/i);
        expect(api.post).not.toHaveBeenCalled();
    });
});