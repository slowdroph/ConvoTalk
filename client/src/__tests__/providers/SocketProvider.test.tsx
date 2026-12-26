import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SocketProvider } from "../../providers/SocketProvider";
import { useSocket } from "../../hooks/useSocket";
import type { MessageQuotaPayload } from "@shared/types";

interface FakeSocket {
    id: string;
    auth: { token?: string };
    on: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    handlers: Record<string, (...args: unknown[]) => void>;
}

const {
    ioMock,
    accessTokenState,
    authState,
    toastMock,
    logoutMock,
    refreshUserMock,
    setMessageQuotaMock,
} = vi.hoisted(() => ({
    ioMock: vi.fn(),
    accessTokenState: { current: "token-1" as string | null },
    authState: {
        current: {
            user: { _id: "u1", name: "Ana" } as {
                _id: string;
                name: string;
            } | null,
            token: "token-1" as string | null,
            login: vi.fn(),
            register: vi.fn(),
            updateUser: vi.fn(),
            refreshUser: vi.fn(),
            setMessageQuota: vi.fn(),
            logout: vi.fn(),
            loading: false,
        },
    },
    toastMock: vi.fn(),
    logoutMock: vi.fn(),
    refreshUserMock: vi.fn(),
    setMessageQuotaMock: vi.fn(),
}));

vi.mock("socket.io-client", () => ({
    io: (...args: unknown[]) => ioMock(...args),
}));

vi.mock("../../services/api", () => ({
    getAccessToken: () => accessTokenState.current,
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => authState.current,
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: toastMock }),
}));

let socketCounter = 0;
const sockets: FakeSocket[] = [];

function makeSocket(): FakeSocket {
    socketCounter += 1;
    const handlers: Record<string, (...args: unknown[]) => void> = {};
    return {
        id: `s-${socketCounter}`,
        auth: { token: "stale" },
        on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handler;
        }),
        disconnect: vi.fn(),
        handlers,
    };
}

function Probe() {
    const { socket, onlineUsers, connected, reconnecting, reconnectAttempt, hasConnectedOnce } =
        useSocket();
    const token =
        socket && typeof socket.auth === "object" && socket.auth
            ? (socket.auth as { token?: string }).token
            : undefined;
    return (
        <div>
            <span data-testid="socket">{socket ? socket.id : "none"}</span>
            <span data-testid="token">{token ?? "none"}</span>
            <span data-testid="connected">{String(connected)}</span>
            <span data-testid="reconnecting">{String(reconnecting)}</span>
            <span data-testid="attempt">{reconnectAttempt}</span>
            <span data-testid="once">{String(hasConnectedOnce)}</span>
            <span data-testid="online">
                {onlineUsers.map((u) => u.userId).join(",")}
            </span>
        </div>
    );
}

function renderProvider() {
    return render(
        <SocketProvider>
            <Probe />
        </SocketProvider>,
    );
}

beforeEach(() => {
    socketCounter = 0;
    sockets.length = 0;
    ioMock.mockReset();
    ioMock.mockImplementation((...args: unknown[]) => {
        const socket = makeSocket();
        const options = args[1] as { auth?: { token?: string } } | undefined;
        if (options?.auth) socket.auth = options.auth;
        sockets.push(socket);
        return socket;
    });
    accessTokenState.current = "token-1";
    authState.current = {
        user: { _id: "u1", name: "Ana" },
        token: "token-1",
        login: vi.fn(),
        register: vi.fn(),
        updateUser: vi.fn(),
        refreshUser: refreshUserMock,
        setMessageQuota: setMessageQuotaMock,
        logout: logoutMock,
        loading: false,
    };
    toastMock.mockReset();
    logoutMock.mockReset();
    refreshUserMock.mockReset();
    setMessageQuotaMock.mockReset();
});

describe("SocketProvider", () => {
    it("cria o socket autenticado e registra os eventos esperados", async () => {
        renderProvider();

        await waitFor(() => expect(ioMock).toHaveBeenCalledTimes(1));
        expect(ioMock).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                auth: { token: "token-1" },
                transports: ["websocket", "polling"],
                reconnection: true,
            }),
        );
        expect(screen.getByTestId("socket")).toHaveTextContent("s-1");
        expect(screen.getByTestId("token")).toHaveTextContent("token-1");
        const events = sockets[0].on.mock.calls.map(([event]) => event);
        expect(events).toEqual(
            expect.arrayContaining([
                "connect",
                "disconnect",
                "reconnect_attempt",
                "reconnect_failed",
                "user_online",
                "user:verified",
                "quota:update",
                "session:force_logout",
            ]),
        );
    });

    it("não cria socket sem token de sessão", async () => {
        authState.current = { ...authState.current, token: null };
        accessTokenState.current = null;

        renderProvider();
        await act(async () => {
            await Promise.resolve();
        });

        expect(ioMock).not.toHaveBeenCalled();
        expect(screen.getByTestId("socket")).toHaveTextContent("none");
    });

    it("controla conexão, reconexão e atualiza o token antes de tentar reconectar", async () => {
        renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalled());
        const socket = sockets[0];

        act(() => socket.handlers.connect());
        expect(screen.getByTestId("connected")).toHaveTextContent("true");
        expect(screen.getByTestId("once")).toHaveTextContent("true");
        expect(toastMock).not.toHaveBeenCalled();

        act(() => socket.handlers.disconnect("transport close"));
        expect(screen.getByTestId("connected")).toHaveTextContent("false");
        expect(screen.getByTestId("reconnecting")).toHaveTextContent("true");

        accessTokenState.current = "fresh-token";
        act(() => socket.handlers.reconnect_attempt());
        expect(screen.getByTestId("attempt")).toHaveTextContent("1");
        expect(socket.auth).toEqual({ token: "fresh-token" });

        act(() => socket.handlers.connect());
        expect(screen.getByTestId("connected")).toHaveTextContent("true");
        expect(screen.getByTestId("reconnecting")).toHaveTextContent("false");
        expect(screen.getByTestId("attempt")).toHaveTextContent("0");
        expect(toastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "success" }),
        );
    });

    it("não marca reconexão em desconexão explícita e ignora disconnect sem token", async () => {
        renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalled());
        const socket = sockets[0];

        act(() => socket.handlers.connect());
        act(() => socket.handlers.disconnect("io server disconnect"));
        expect(screen.getByTestId("connected")).toHaveTextContent("false");
        expect(screen.getByTestId("reconnecting")).toHaveTextContent("false");

        act(() => socket.handlers.connect());
        accessTokenState.current = null;
        act(() => socket.handlers.disconnect("transport close"));
        expect(screen.getByTestId("connected")).toHaveTextContent("true");
    });

    it("limpa estado e mostra erro quando a reconexão falha", async () => {
        renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalled());
        const socket = sockets[0];

        act(() => socket.handlers.connect());
        act(() => socket.handlers.disconnect("transport close"));
        act(() => socket.handlers.reconnect_attempt());
        act(() => socket.handlers.reconnect_failed());

        expect(screen.getByTestId("reconnecting")).toHaveTextContent("false");
        expect(screen.getByTestId("attempt")).toHaveTextContent("0");
        expect(toastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "error" }),
        );
    });

    it("encaminha usuários online, verificação de email e atualização de cota", async () => {
        renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalled());
        const socket = sockets[0];
        const quota: MessageQuotaPayload = {
            limit: 20,
            used: 1,
            remaining: 19,
            resetAt: "2026-01-02T00:00:00.000Z",
        };

        act(() => {
            socket.handlers.user_online([
                {
                    userId: "u1",
                    name: "Ana",
                    avatar: "",
                    status: "",
                    online: true,
                },
            ]);
        });
        expect(screen.getByTestId("online")).toHaveTextContent("u1");

        act(() => socket.handlers["user:verified"]());
        expect(refreshUserMock).toHaveBeenCalledTimes(1);

        act(() => socket.handlers["quota:update"](quota));
        expect(setMessageQuotaMock).toHaveBeenCalledWith(quota);
    });

    it("faz logout forçado com aviso traduzido para o motivo recebido", async () => {
        renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalled());
        const socket = sockets[0];

        act(() =>
            socket.handlers["session:force_logout"]({
                reason: "remote_logout",
            }),
        );

        expect(toastMock).toHaveBeenCalledWith(
            expect.objectContaining({
                type: "warning",
                message: expect.any(String),
            }),
        );
        expect(logoutMock).toHaveBeenCalledWith({
            remote: false,
            reason: "force_logout",
        });

        toastMock.mockClear();
        logoutMock.mockClear();
        accessTokenState.current = null;
        act(() =>
            socket.handlers["session:force_logout"]({ reason: "unknown" }),
        );
        expect(toastMock).not.toHaveBeenCalled();
        expect(logoutMock).not.toHaveBeenCalled();
    });

    it("desconecta o socket e limpa estado ao desmontar", async () => {
        const view = renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalled());
        const socket = sockets[0];

        view.unmount();

        expect(socket.disconnect).toHaveBeenCalledTimes(1);
    });

    it("recria o socket ao trocar o token de autenticação", async () => {
        const view = renderProvider();
        await waitFor(() => expect(ioMock).toHaveBeenCalledTimes(1));

        authState.current = {
            ...authState.current,
            token: "token-2",
        };
        accessTokenState.current = "token-2";
        view.rerender(
            <SocketProvider>
                <Probe />
            </SocketProvider>,
        );

        await waitFor(() => expect(ioMock).toHaveBeenCalledTimes(2));
        expect(sockets[0].disconnect).toHaveBeenCalledTimes(1);
        expect(ioMock).toHaveBeenLastCalledWith(
            expect.any(String),
            expect.objectContaining({ auth: { token: "token-2" } }),
        );
        expect(screen.getByTestId("socket")).toHaveTextContent("s-2");
    });
});
