import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PasswordForm from "../../components/Settings/PasswordForm";
import api from "../../services/api";
import i18n from "../../i18n";

vi.mock("../../services/api", () => ({
    default: { put: vi.fn() },
}));

const apiPut = vi.mocked(api.put);

function fields(container: HTMLElement) {
    return {
        current: container.querySelector("#currentPassword") as HTMLInputElement,
        next: container.querySelector("#newPassword") as HTMLInputElement,
        confirm: container.querySelector("#confirmPassword") as HTMLInputElement,
        form: container.querySelector("form") as HTMLFormElement,
    };
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("PasswordForm", () => {
    it("valida confirmação diferente e senha curta sem chamar a API", async () => {
        const { container } = render(<PasswordForm />);
        const { current, next, confirm, form } = fields(container);
        fireEvent.change(current, { target: { value: "atual123" } });
        fireEvent.change(next, { target: { value: "novaSenha1" } });
        fireEvent.change(confirm, { target: { value: "outraSenha1" } });

        fireEvent.submit(form);
        const mismatchAlert = await screen.findByRole("alert");
        expect(mismatchAlert).toHaveTextContent(
            i18n.t("settings:password.mismatch"),
        );
        expect(mismatchAlert).toHaveClass(
            "bg-error-surface",
            "border-error-border",
            "text-error",
        );
        expect(apiPut).not.toHaveBeenCalled();

        fireEvent.change(next, { target: { value: "curta" } });
        fireEvent.change(confirm, { target: { value: "curta" } });
        fireEvent.submit(form);
        await waitFor(() =>
            expect(screen.getByRole("alert")).toHaveTextContent(
                i18n.t("settings:password.tooShort"),
            ),
        );
        expect(apiPut).not.toHaveBeenCalled();
    });

    it("envia a troca de senha, mostra sucesso e limpa os campos", async () => {
        apiPut.mockResolvedValue({ data: {} });
        const { container } = render(<PasswordForm />);
        const { current, next, confirm, form } = fields(container);
        fireEvent.change(current, { target: { value: "atual123" } });
        fireEvent.change(next, { target: { value: "novaSenha1" } });
        fireEvent.change(confirm, { target: { value: "novaSenha1" } });

        fireEvent.submit(form);

        await waitFor(() =>
            expect(apiPut).toHaveBeenCalledWith("/user/password", {
                currentPassword: "atual123",
                newPassword: "novaSenha1",
            }),
        );
        const successAlert = await screen.findByRole("alert");
        expect(successAlert).toHaveTextContent(
            i18n.t("settings:password.success"),
        );
        expect(successAlert).toHaveClass(
            "bg-success-surface",
            "border-success-border",
            "text-success",
        );
        expect(current).toHaveValue("");
        expect(next).toHaveValue("");
        expect(confirm).toHaveValue("");

        const submit = screen.getByRole("button", {
            name: i18n.t("settings:password.submit"),
        });
        expect(submit).toHaveClass("bg-primary", "text-on-primary");
        expect(submit).not.toHaveClass("bg-emerald-500");
    });

    it("exibe erro da API e preserva os valores", async () => {
        apiPut.mockRejectedValue({
            response: {
                data: {
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Senha atual incorreta.",
                    },
                },
            },
        });
        const { container } = render(<PasswordForm />);
        const { current, next, confirm, form } = fields(container);
        fireEvent.change(current, { target: { value: "atual123" } });
        fireEvent.change(next, { target: { value: "novaSenha1" } });
        fireEvent.change(confirm, { target: { value: "novaSenha1" } });

        fireEvent.submit(form);

        const errorAlert = await screen.findByRole("alert");
        expect(errorAlert).toHaveTextContent(i18n.t("errors:VALIDATION_ERROR"));
        expect(errorAlert).toHaveClass(
            "bg-error-surface",
            "border-error-border",
            "text-error",
        );
        expect(current).toHaveValue("atual123");
        expect(next).toHaveValue("novaSenha1");
    });
});
