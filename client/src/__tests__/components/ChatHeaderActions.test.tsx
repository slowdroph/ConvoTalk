import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ChatHeaderActions from "../../components/Chat/ChatHeaderActions";

const baseProps = {
    roomType: "direct" as const,
    canManageGroup: false,
    callDisabled: false,
    onStartCall: vi.fn(),
    isBlocked: false,
    onToggleBlock: vi.fn(),
    searchOpen: false,
    onToggleSearch: vi.fn(),
    onOpenExport: vi.fn(),
    onOpenPinned: vi.fn(),
    onOpenGroupSettings: vi.fn(),
    onClearConversation: vi.fn(),
    pinnedCount: 2,
};

function openMenu() {
    const trigger = document.querySelector(
        'button[aria-haspopup="menu"]',
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger as HTMLButtonElement);
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("ChatHeaderActions", () => {
    it("inicia chamadas e executa ações do menu em conversa direta", () => {
        const props = { ...baseProps };
        render(<ChatHeaderActions {...props} />);

        fireEvent.click(screen.getByRole("button", { name: "Chamada de voz" }));
        fireEvent.click(screen.getByRole("button", { name: "Vídeo chamada" }));
        expect(props.onStartCall).toHaveBeenNthCalledWith(1, "audio");
        expect(props.onStartCall).toHaveBeenNthCalledWith(2, "video");

        openMenu();
        expect(screen.getByText("2")).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("menuitem", { name: "Buscar mensagens" }),
        );
        expect(props.onToggleSearch).toHaveBeenCalledTimes(1);

        openMenu();
        fireEvent.click(
            screen.getByRole("menuitem", { name: /Mensagens fixadas/ }),
        );
        expect(props.onOpenPinned).toHaveBeenCalledTimes(1);

        openMenu();
        fireEvent.click(
            screen.getByRole("menuitem", { name: "Exportar conversa" }),
        );
        expect(props.onOpenExport).toHaveBeenCalledTimes(1);

        openMenu();
        fireEvent.click(
            screen.getByRole("menuitem", { name: "Bloquear usuário" }),
        );
        expect(props.onToggleBlock).toHaveBeenCalledTimes(1);

        openMenu();
        fireEvent.click(
            screen.getByRole("menuitem", { name: "Limpar conversa" }),
        );
        expect(props.onClearConversation).toHaveBeenCalledTimes(1);
    });

    it("bloqueia chamadas desabilitadas e exibe estado de usuário bloqueado", () => {
        render(
            <ChatHeaderActions
                {...baseProps}
                callDisabled
                isBlocked
                searchOpen
            />,
        );

        expect(
            screen.getByRole("button", { name: "Chamada de voz" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("button", { name: "Vídeo chamada" }),
        ).toBeDisabled();

        openMenu();
        expect(
            screen.getAllByText("Indisponível").length,
        ).toBeGreaterThanOrEqual(2);
        fireEvent.click(
            screen.getByRole("menuitem", { name: "Desbloquear usuário" }),
        );
        expect(baseProps.onToggleBlock).toHaveBeenCalledTimes(1);
    });

    it("mostra configurações apenas para administradores de grupo", () => {
        const props = { ...baseProps, roomType: "group" as const };
        const { rerender } = render(<ChatHeaderActions {...props} />);

        expect(
            screen.queryByRole("button", { name: "Chamada de voz" }),
        ).not.toBeInTheDocument();
        openMenu();
        expect(
            screen.queryByRole("menuitem", {
                name: "Configurações do grupo",
            }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("menuitem", { name: "Bloquear usuário" }),
        ).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("menuitem", { name: "Buscar mensagens" }),
       );

        rerender(
            <ChatHeaderActions
                {...props}
                canManageGroup
                onOpenGroupSettings={props.onOpenGroupSettings}
            />,
        );
        openMenu();
        fireEvent.click(
            screen.getByRole("menuitem", {
                name: "Configurações do grupo",
            }),
        );
        expect(props.onOpenGroupSettings).toHaveBeenCalledTimes(1);
    });
});
