import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ChatHeader from "../../components/Chat/ChatHeader";
import { BottomNavContext } from "../../contexts/BottomNavContext";

const baseProps = {
    roomType: "direct" as "direct" | "group",
    canManageGroup: false,
    displayName: "Maria",
    avatarUrl: "",
    avatarName: "Maria",
    isOtherOnline: true,
    onlineCount: 0,
    participantCount: 2,
    otherUserLastSeen: null,
    otherStatus: "Disponível",
    otherCountry: "BR",
    onOpenSidebar: vi.fn(),
    callDisabled: false,
    onStartCall: vi.fn(),
    isBlocked: false,
    onToggleBlock: vi.fn(),
    searchOpen: false,
    onToggleSearch: vi.fn(),
    onOpenExport: vi.fn(),
    onOpenPinned: vi.fn(),
    onOpenGroupSettings: vi.fn(),
    onOpenGroupInfo: vi.fn(),
    onOpenUserInfo: vi.fn(),
    onClearConversation: vi.fn(),
};

function renderHeader(props: Partial<typeof baseProps> = {}) {
    const toggleManual = vi.fn();
    const utils = render(
        <BottomNavContext.Provider
            value={{
                hidden: false,
                manualHidden: false,
                toggleManual,
                setComposerActive: vi.fn(),
            }}
        >
            <ChatHeader {...baseProps} {...props} />
        </BottomNavContext.Provider>,
    );
    return { ...utils, toggleManual };
}

describe("ChatHeader", () => {
    it("mostra status, país e abre informações em conversa direta", () => {
        const props = {
            onOpenSidebar: vi.fn(),
            onOpenUserInfo: vi.fn(),
            onOpenGroupInfo: vi.fn(),
        };
        renderHeader(props);

        expect(screen.getByText("Maria")).toBeInTheDocument();
        expect(screen.getByText("Online")).toBeInTheDocument();
        expect(screen.getByText("Disponível")).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Abrir lista de conversas" }),
        );
        expect(props.onOpenSidebar).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByTitle("Ver informações do usuário"),
        );
        expect(props.onOpenUserInfo).toHaveBeenCalledTimes(1);
        expect(props.onOpenGroupInfo).not.toHaveBeenCalled();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Recolher barra de navegação",
            }),
        );
    });

    it("mostra último acesso offline e alterna barra de navegação", () => {
        const { toggleManual } = renderHeader({
            isOtherOnline: false,
            otherUserLastSeen: null,
        });

        expect(screen.getByText(/desconhecido/i)).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", {
                name: "Recolher barra de navegação",
            }),
        );
        expect(toggleManual).toHaveBeenCalledTimes(1);
    });

    it("mostra contagem de online/participantes e abre informações do grupo", () => {
        const props = {
            onOpenGroupInfo: vi.fn(),
            onOpenUserInfo: vi.fn(),
        };
        const { rerender } = renderHeader({
            ...props,
            roomType: "group",
            onlineCount: 3,
        } as Partial<typeof baseProps>);
        expect(screen.getByText("3 online")).toBeInTheDocument();
        fireEvent.click(
            screen.getByTitle("Ver informações do grupo"),
        );
        expect(props.onOpenGroupInfo).toHaveBeenCalledTimes(1);

        rerender(
            <BottomNavContext.Provider
                value={{
                    hidden: false,
                    manualHidden: true,
                    toggleManual: vi.fn(),
                    setComposerActive: vi.fn(),
                }}
            >
                <ChatHeader
                    {...baseProps}
                    {...props}
                    roomType="group"
                    onlineCount={0}
                    participantCount={7}
                    onOpenSidebar={undefined}
                />
            </BottomNavContext.Provider>,
        );
        expect(screen.getByText("7 participantes")).toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: "Mostrar barra de navegação",
            }),
        ).toHaveAttribute("aria-pressed", "true");
        expect(
            screen.queryByRole("button", {
                name: "Abrir lista de conversas",
            }),
        ).toBeNull();
    });
});
