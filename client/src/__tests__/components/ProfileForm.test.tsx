import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProfileForm from "../../components/Settings/ProfileForm";
import api from "../../services/api";

const { authState } = vi.hoisted(() => ({
    authState: {
        user: {
            _id: "me",
            name: "Eu",
            email: "me@example.com",
            publicId: "ME",
            avatar: "",
            verified: true,
        },
        updateUser: vi.fn(),
    },
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => authState,
}));

vi.mock("../../services/api", () => ({
    default: { put: vi.fn() },
}));

const apiPut = vi.mocked(api.put);

beforeEach(() => {
    vi.clearAllMocks();
    authState.user = {
        _id: "me",
        name: "Eu",
        email: "me@example.com",
        publicId: "ME",
        avatar: "",
        verified: true,
    };
});

describe("ProfileForm", () => {
    it("atualiza o nome sem exigir senha quando o email não muda", async () => {
        apiPut.mockResolvedValue({
            data: { ...authState.user, name: "Novo Nome" },
        });
        const { container } = render(<ProfileForm />);
        const nameInput = container.querySelector("#input-nome") as HTMLInputElement;
        const form = container.querySelector("form") as HTMLFormElement;
        fireEvent.change(nameInput, { target: { value: "Novo Nome" } });

        expect(container.querySelector("#currentPassword")).toBeNull();
        fireEvent.submit(form);

        await waitFor(() =>
            expect(apiPut).toHaveBeenCalledWith("/user/profile", {
                name: "Novo Nome",
                email: "me@example.com",
                currentPassword: "",
            }),
        );
        expect(authState.updateUser).toHaveBeenCalledWith({
            ...authState.user,
            name: "Novo Nome",
        });
        expect(await screen.findByRole("alert")).toBeInTheDocument();
    });

    it("pede senha ao trocar email e trata alteração pendente", async () => {
        apiPut.mockResolvedValue({
            data: {
                ...authState.user,
                pendingEmail: "novo@example.com",
                emailPending: true,
            },
        });
        const { container } = render(<ProfileForm />);
        const emailInput = container.querySelector(
            "#input-email",
        ) as HTMLInputElement;
        const form = container.querySelector("form") as HTMLFormElement;
        fireEvent.change(emailInput, { target: { value: "novo@example.com" } });

        const passwordInput = container.querySelector(
            "#currentPassword",
        ) as HTMLInputElement;
        expect(passwordInput).not.toBeNull();
        fireEvent.change(passwordInput, { target: { value: "secret123" } });
        fireEvent.submit(form);

        await waitFor(() =>
            expect(apiPut).toHaveBeenCalledWith("/user/profile", {
                name: "Eu",
                email: "novo@example.com",
                currentPassword: "secret123",
            }),
        );
        expect(authState.updateUser).toHaveBeenCalledWith(
            expect.objectContaining({ pendingEmail: "novo@example.com" }),
        );
        await waitFor(() => expect(emailInput).toHaveValue("me@example.com"));
        expect(container.querySelector("#currentPassword")).toBeNull();
        expect(await screen.findByRole("alert")).toBeInTheDocument();
    });

    it("exibe erro quando a API rejeita e não atualiza o usuário", async () => {
        apiPut.mockRejectedValue({
            response: {
                data: {
                    error: {
                        code: "INVALID_CREDENTIALS",
                        message: "Senha incorreta.",
                    },
                },
            },
        });
        const { container } = render(<ProfileForm />);
        const form = container.querySelector("form") as HTMLFormElement;
        fireEvent.change(
            container.querySelector("#input-nome") as HTMLInputElement,
            { target: { value: "Outro" } },
        );

        fireEvent.submit(form);

        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(authState.updateUser).not.toHaveBeenCalled();
    });

    it("bloqueia edição do nome para usuário não verificado", () => {
        authState.user = { ...authState.user, verified: false };
        const { container } = render(<ProfileForm />);

        expect(container.querySelector("#input-nome")).toBeDisabled();
        expect(
            screen.getByText("Confirme seu email para alterar seu nome."),
        ).toBeInTheDocument();
    });
});
