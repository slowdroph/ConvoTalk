import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Dialog from "../../components/ui/Dialog";
import i18n from "../../i18n";

const closeLabel = () => i18n.t("common:actions.close");

function NestedDialogsHarness() {
    const [outerOpen, setOuterOpen] = useState(false);
    const [innerOpen, setInnerOpen] = useState(false);

    return (
        <div>
            <button type="button" onClick={() => setOuterOpen(true)}>
                Abrir externo
            </button>
            <Dialog
                open={outerOpen}
                title="Externo"
                onClose={() => setOuterOpen(false)}
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setOuterOpen(false)}
                        >
                            Fechar externo
                        </button>
                        <button
                            type="button"
                            onClick={() => setInnerOpen(true)}
                        >
                            Abrir interno
                        </button>
                    </>
                }
            >
                Conteúdo externo
            </Dialog>
            <Dialog
                open={innerOpen}
                title="Interno"
                onClose={() => setInnerOpen(false)}
                footer={
                    <button
                        type="button"
                        onClick={() => setInnerOpen(false)}
                    >
                        Fechar interno
                    </button>
                }
            >
                Conteúdo interno
            </Dialog>
        </div>
    );
}

function DialogHarness() {
    const [open, setOpen] = useState(false);

    return (
        <div>
            <button type="button" onClick={() => setOpen(true)}>
                Abrir diálogo
            </button>
            <Dialog
                open={open}
                title="Confirmação"
                onClose={() => setOpen(false)}
                footer={
                    <>
                        <button type="button" onClick={() => setOpen(false)}>
                            Cancelar
                        </button>
                        <button type="button">Confirmar</button>
                    </>
                }
            >
                Conteúdo
            </Dialog>
        </div>
    );
}

function AsyncCloseHarness() {
    const [open, setOpen] = useState(false);
    const closeLater = () => {
        window.setTimeout(() => setOpen(false), 0);
    };

    return (
        <div>
            <button type="button" onClick={() => setOpen(true)}>
                Abrir assíncrono
            </button>
            <Dialog
                open={open}
                title="Fechar depois"
                onClose={closeLater}
                footer={
                    <button type="button" onClick={closeLater}>
                        Fechar assíncrono
                    </button>
                }
            >
                Conteúdo
            </Dialog>
        </div>
    );
}

describe("Dialog modal foundation", () => {
    it("expõe nome, descrição e foca o alvo data-autofocus", () => {
        render(
            <Dialog
                open
                title="Configurações"
                description="Descrição do diálogo"
                onClose={vi.fn()}
                footer={
                    <>
                        <button type="button">Cancelar</button>
                        <button type="button" data-autofocus="true">
                            Salvar
                        </button>
                    </>
                }
            >
                Conteúdo
            </Dialog>,
        );

        const dialog = screen.getByRole("dialog", {
            name: "Configurações",
        });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(dialog).toHaveAccessibleDescription(
            "Descrição do diálogo",
        );
        expect(screen.getByRole("button", { name: "Salvar" })).toHaveFocus();
    });

    it("ignora data-autofocus desabilitado ou oculto e usa o rodapé", () => {
        render(
            <Dialog
                open
                title="Fallback"
                onClose={vi.fn()}
                footer={
                    <>
                        <button
                            type="button"
                            data-autofocus="true"
                            disabled
                        >
                            Auto desabilitado
                        </button>
                        <button type="button" data-autofocus="true" hidden>
                            Auto oculto
                        </button>
                        <button type="button">Cancelar</button>
                        <button type="button">Excluir</button>
                    </>
                }
            >
                Conteúdo
            </Dialog>,
        );

        expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    });

    it("sem rodapé foca o primeiro controle focalizável", () => {
        render(<Dialog open title="Sem rodapé" onClose={vi.fn()} />);

        expect(
            screen.getByRole("button", { name: closeLabel() }),
        ).toHaveFocus();
    });

    it("mantém Tab e Shift+Tab dentro do diálogo e ignora controles indisponíveis", () => {
        render(
            <Dialog open title="Foco" onClose={vi.fn()}>
                <button type="button">Primeiro</button>
                <button type="button" disabled>
                    Desabilitado
                </button>
                <button type="button" hidden>
                    Oculto
                </button>
                <button type="button" style={{ display: "none" }}>
                    Display none
                </button>
                <button type="button" style={{ visibility: "hidden" }}>
                    Visibility hidden
                </button>
                <input type="hidden" defaultValue="oculto" />
                <button type="button">Último</button>
            </Dialog>,
        );

        const close = screen.getByRole("button", { name: closeLabel() });
        const first = screen.getByRole("button", { name: "Primeiro" });
        const last = screen.getByRole("button", { name: "Último" });

        expect(close).toHaveFocus();

        last.focus();
        fireEvent.keyDown(last, { key: "Tab" });
        expect(close).toHaveFocus();

        fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
        expect(last).toHaveFocus();

        last.setAttribute("disabled", "");
        first.focus();
        fireEvent.keyDown(first, { key: "Tab" });
        expect(close).toHaveFocus();

        last.removeAttribute("disabled");
        last.hidden = true;
        first.focus();
        fireEvent.keyDown(first, { key: "Tab" });
        expect(close).toHaveFocus();
    });

    it("mantém o foco no único controle ou painel quando não há outros", () => {
        render(<Dialog open title="Único" onClose={vi.fn()} />);

        const close = screen.getByRole("button", { name: closeLabel() });
        expect(close).toHaveFocus();

        fireEvent.keyDown(close, { key: "Tab" });
        expect(close).toHaveFocus();

        fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
        expect(close).toHaveFocus();
    });

    it("redireciona o foco quando ele tenta sair do diálogo", () => {
        render(
            <>
                <button type="button">Fora</button>
                <Dialog open title="Contido" onClose={vi.fn()} />
            </>,
        );

        const outside = screen.getByRole("button", { name: "Fora" });
        outside.focus();

        expect(
            screen.getByRole("button", { name: closeLabel() }),
        ).toHaveFocus();
    });

    it("usa o onClose mais recente ao fechar com Escape", () => {
        const firstClose = vi.fn();
        const secondClose = vi.fn();
        const { rerender } = render(
            <Dialog open title="Atualizado" onClose={firstClose} />,
        );

        rerender(<Dialog open title="Atualizado" onClose={secondClose} />);
        fireEvent.keyDown(document, { key: "Escape" });

        expect(firstClose).not.toHaveBeenCalled();
        expect(secondClose).toHaveBeenCalledTimes(1);
    });

    it("fecha apenas o diálogo do topo e restaura o foco aninhado", async () => {
        const user = userEvent.setup();
        const { container } = render(<NestedDialogsHarness />);
        const outerTrigger = screen.getByRole("button", {
            name: "Abrir externo",
        });

        await user.click(outerTrigger);
        const outerDialog = screen.getByRole("dialog", { name: "Externo" });
        const outerLayer = outerDialog.parentElement;
        expect(outerLayer).not.toBeNull();
        expect(container).toHaveAttribute("inert");
        expect(outerLayer).not.toHaveAttribute("inert");

        const openInner = screen.getByRole("button", {
            name: "Abrir interno",
        });
        await user.click(openInner);

        const innerDialog = screen.getByRole("dialog", { name: "Interno" });
        const innerLayer = innerDialog.parentElement;
        expect(innerLayer).not.toBeNull();
        expect(container).toHaveAttribute("inert");
        expect(outerLayer).toHaveAttribute("inert");
        expect(innerLayer).not.toHaveAttribute("inert");

        const innerClose = within(innerDialog).getByRole("button", {
            name: closeLabel(),
        });
        const innerFooter = within(innerDialog).getByRole("button", {
            name: "Fechar interno",
        });
        expect(innerFooter).toHaveFocus();

        fireEvent.keyDown(innerFooter, { key: "Tab" });
        expect(innerClose).toHaveFocus();
        fireEvent.keyDown(innerClose, { key: "Tab", shiftKey: true });
        expect(innerFooter).toHaveFocus();

        fireEvent.keyDown(document, { key: "Escape" });
        await waitFor(() =>
            expect(
                screen.queryByRole("dialog", { name: "Interno" }),
            ).not.toBeInTheDocument(),
        );
        expect(
            screen.getByRole("dialog", { name: "Externo" }),
        ).toBeInTheDocument();
        expect(outerLayer).not.toHaveAttribute("inert");
        expect(container).toHaveAttribute("inert");
        expect(openInner).toHaveFocus();

        fireEvent.keyDown(document, { key: "Escape" });
        await waitFor(() =>
            expect(
                screen.queryByRole("dialog", { name: "Externo" }),
            ).not.toBeInTheDocument(),
        );
        expect(container).not.toHaveAttribute("inert");
        expect(outerTrigger).toHaveFocus();
    });

    it("restaura inert preservando estado pré-existente e sem aria-hidden", async () => {
        const user = userEvent.setup();
        const preInert = document.createElement("div");
        preInert.setAttribute("inert", "");
        document.body.appendChild(preInert);

        try {
            const { container } = render(<DialogHarness />);
            const trigger = screen.getByRole("button", {
                name: "Abrir diálogo",
            });
            await user.click(trigger);

            const dialog = screen.getByRole("dialog", {
                name: "Confirmação",
            });
            const layer = dialog.parentElement;
            expect(layer).not.toBeNull();
            expect(container).toHaveAttribute("inert");
            expect(container).not.toHaveAttribute("aria-hidden");
            expect(layer).not.toHaveAttribute("inert");
            expect(preInert).toHaveAttribute("inert");

            await user.click(
                within(dialog).getByRole("button", { name: closeLabel() }),
            );
            expect(
                screen.queryByRole("dialog", { name: "Confirmação" }),
            ).not.toBeInTheDocument();
            expect(container).not.toHaveAttribute("inert");
            expect(preInert).toHaveAttribute("inert");
            expect(trigger).toHaveFocus();
        } finally {
            preInert.remove();
        }
    });

    it("conta bloqueios de rolagem em diálogos aninhados e restaura o estilo exato", async () => {
        const user = userEvent.setup();
        document.body.style.overflow = "scroll";

        try {
            render(<NestedDialogsHarness />);
            await user.click(
                screen.getByRole("button", { name: "Abrir externo" }),
            );
            expect(document.body.style.overflow).toBe("hidden");

            await user.click(
                screen.getByRole("button", { name: "Abrir interno" }),
            );
            expect(document.body.style.overflow).toBe("hidden");

            fireEvent.keyDown(document, { key: "Escape" });
            await waitFor(() =>
                expect(
                    screen.queryByRole("dialog", { name: "Interno" }),
                ).not.toBeInTheDocument(),
            );
            expect(document.body.style.overflow).toBe("hidden");

            fireEvent.keyDown(document, { key: "Escape" });
            await waitFor(() =>
                expect(
                    screen.queryByRole("dialog", { name: "Externo" }),
                ).not.toBeInTheDocument(),
            );
            expect(document.body.style.overflow).toBe("scroll");
        } finally {
            document.body.style.overflow = "";
        }
    });

    it("restaura o foco após fechamento assíncrono", async () => {
        const user = userEvent.setup();
        render(<AsyncCloseHarness />);
        const trigger = screen.getByRole("button", {
            name: "Abrir assíncrono",
        });

        await user.click(trigger);
        const closeButton = screen.getByRole("button", {
            name: "Fechar assíncrono",
        });
        expect(closeButton).toHaveFocus();

        await user.click(closeButton);
        await waitFor(() =>
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );
        expect(trigger).toHaveFocus();
    });

    it("expõe botão de fechar com alvo de 44px e anel de foco semântico", async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        render(<Dialog open title="Fechar" onClose={onClose} />);

        const close = screen.getByRole("button", { name: closeLabel() });
        expect(close).toHaveClass(
            "inline-flex",
            "h-11",
            "w-11",
            "items-center",
            "justify-center",
        );
        expect(close).toHaveClass(
            "focus-visible:outline-2",
            "focus-visible:outline-offset-2",
            "focus-visible:outline-focus-ring",
        );
        expect(close).not.toHaveClass("focus-visible:outline-none");

        const icon = close.querySelector("svg");
        expect(icon).toHaveClass("h-4", "w-4");
        expect(icon).toHaveAttribute("aria-hidden", "true");

        await user.click(close);
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
