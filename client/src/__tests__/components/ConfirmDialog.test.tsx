import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ConfirmDialog from "../../components/ui/ConfirmDialog";

function renderDialog(
    props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {},
) {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const onExtra = vi.fn();
    render(
        <ConfirmDialog
            isOpen
            title="Excluir mensagem"
            message="Como deseja excluir esta mensagem?"
            cancelLabel="Cancelar"
            confirmLabel="Para todos"
            extraButton={{ label: "Só pra mim", onExtra }}
            danger
            onConfirm={onConfirm}
            onCancel={onCancel}
            {...props}
        />,
    );
    return { onConfirm, onCancel, onExtra };
}

describe("ConfirmDialog", () => {
    it("expõe um diálogo modal com título e descrição", () => {
        renderDialog();

        const dialog = screen.getByRole("dialog", {
            name: "Excluir mensagem",
        });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(dialog).toHaveAccessibleDescription(
            "Como deseja excluir esta mensagem?",
        );
    });

    it("foca a ação segura por padrão em confirmação destrutiva", () => {
        renderDialog();

        expect(
            screen.getByRole("button", { name: "Cancelar" }),
        ).toHaveFocus();
        expect(
            screen.getByRole("button", { name: "Para todos" }),
        ).not.toHaveFocus();
    });

    it("aciona confirmar, ação extra e cancelar", () => {
        const { onConfirm, onCancel, onExtra } = renderDialog();

        fireEvent.click(screen.getByRole("button", { name: "Para todos" }));
        fireEvent.click(screen.getByRole("button", { name: "Só pra mim" }));
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(onExtra).toHaveBeenCalledTimes(1);
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("fecha com Escape", () => {
        const { onCancel } = renderDialog();

        fireEvent.keyDown(document, { key: "Escape" });

        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("fecha ao clicar fora do painel", () => {
        const { onCancel } = renderDialog();

        const overlay = screen.getByRole("dialog").parentElement;
        expect(overlay).not.toBeNull();
        fireEvent.click(overlay as HTMLElement);

        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("não renderiza nada quando fechado", () => {
        renderDialog({ isOpen: false });

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});
