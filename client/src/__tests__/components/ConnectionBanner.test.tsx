import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConnectionBanner from "../../components/Chat/ConnectionBanner";
import { AuthContext } from "../../contexts/AuthContext";
import type { AuthContextType } from "../../contexts/AuthContext";
import { useSocket } from "../../hooks/useSocket";

vi.mock("../../hooks/useSocket", () => ({
    useSocket: vi.fn(),
}));

const useSocketMock = vi.mocked(useSocket);

const connectedState = {
    connected: true,
    reconnecting: false,
    reconnectAttempt: 0,
    hasConnectedOnce: true,
};

beforeEach(() => {
    useSocketMock.mockReset();
    useSocketMock.mockReturnValue({
        ...connectedState,
        socket: null,
        onlineUsers: [],
    } as unknown as ReturnType<typeof useSocket>);
});

describe("ConnectionBanner", () => {
    it("oculta quando conectado ou sem estado de conexão", () => {
        const { container, rerender } = render(<ConnectionBanner />);
        expect(container).toBeEmptyDOMElement();

        useSocketMock.mockReturnValue({
            ...connectedState,
            connected: false,
            reconnecting: false,
            hasConnectedOnce: false,
            socket: null,
            onlineUsers: [],
        } as unknown as ReturnType<typeof useSocket>);
        rerender(<ConnectionBanner />);
        expect(container).toBeEmptyDOMElement();
    });

    it("oculta durante logout quando existe usuário autenticado", () => {
        useSocketMock.mockReturnValue({
            ...connectedState,
            connected: false,
            hasConnectedOnce: true,
            socket: null,
            onlineUsers: [],
        } as unknown as ReturnType<typeof useSocket>);
        const { container } = render(
            <AuthContext.Provider
                value={{ user: null } as unknown as AuthContextType}
            >
                <ConnectionBanner />
            </AuthContext.Provider>,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("mostra estado offline e botão de reconectar", () => {
        useSocketMock.mockReturnValue({
            ...connectedState,
            connected: false,
            hasConnectedOnce: true,
            socket: null,
            onlineUsers: [],
        } as unknown as ReturnType<typeof useSocket>);

        render(<ConnectionBanner />);
        expect(screen.getByRole("button")).toBeInTheDocument();
        expect(screen.getByText(/sem conexão/i)).toBeInTheDocument();
    });

    it("mostra tentativa de reconexão com contador", () => {
        useSocketMock.mockReturnValue({
            ...connectedState,
            connected: false,
            reconnecting: true,
            reconnectAttempt: 3,
            socket: null,
            onlineUsers: [],
        } as unknown as ReturnType<typeof useSocket>);

        render(<ConnectionBanner />);
        expect(screen.getByText(/3/)).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });
});
