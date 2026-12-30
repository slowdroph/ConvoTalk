import { StrictMode, useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
    MemoryRouter,
    Route,
    Routes,
    useLocation,
    useNavigate,
} from "react-router-dom";
import ChatPage from "../../pages/ChatPage";
import { RoomsProvider } from "../../providers/RoomsProvider";
import { useRooms } from "../../hooks/useRooms";
import api from "../../services/api";
import i18n from "../../i18n";
import type { RoomsContextType } from "../../contexts/RoomsContext";
import type { Room, ConversationPreferencesPayload } from "../../types";

const { toastMock, useNotificationsMock } = vi.hoisted(() => ({
    toastMock: vi.fn(),
    useNotificationsMock: vi.fn(),
}));

const socketHandlers = new Map<
    string,
    Set<(...args: unknown[]) => void>
>();

const socket = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        const handlers = socketHandlers.get(event) ?? new Set();
        handlers.add(handler);
        socketHandlers.set(event, handlers);
    }),
    off: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        const handlers = socketHandlers.get(event);
        if (!handlers) return;
        handlers.delete(handler);
        if (handlers.size === 0) socketHandlers.delete(event);
    }),
    emit: vi.fn(),
    connected: true,
};

vi.mock("../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: { _id: "me", name: "Eu" } }),
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ socket, connected: true, onlineUsers: [] }),
}));

vi.mock("../../hooks/useNotifications", () => ({
    useNotifications: useNotificationsMock,
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: toastMock }),
}));

vi.mock("../../lib/offlineStorage", () => ({
    getPendingMessages: async () => [],
    removePendingMessage: async () => {},
}));

vi.mock("../../components/Chat/ConnectionBanner", () => ({
    default: () => null,
}));

vi.mock("../../components/Chat/CallModal", () => ({
    default: () => null,
}));

vi.mock("../../components/Chat/SuggestedUsers", () => ({
    default: () => null,
}));

vi.mock("../../components/Chat/ChatWindow", () => ({
    default: ({
        roomId,
        roomName,
        onRoomDeleted,
        onRoomLeft,
    }: {
        roomId: string;
        roomName: string;
        onRoomDeleted?: (roomId: string) => void;
        onRoomLeft?: (roomId: string) => void;
    }) => (
        <div>
            <p data-testid="chat-window">{roomName}</p>
            <span data-testid="chat-room-id">{roomId}</span>
            {onRoomDeleted && (
                <button
                    type="button"
                    data-testid="chat-delete-room"
                    onClick={() => onRoomDeleted(roomId)}
                >
                    excluir grupo
                </button>
            )}
            {onRoomLeft && (
                <button
                    type="button"
                    data-testid="chat-leave-room"
                    onClick={() => onRoomLeft(roomId)}
                >
                    sair do grupo
                </button>
            )}
        </div>
    ),
}));

vi.mock("../../components/Sidebar/Sidebar", () => ({
    default: ({
        rooms,
        activeRoom,
        onSelectRoom,
        onDeleteRoom,
    }: {
        rooms: Room[];
        activeRoom: string | null;
        onSelectRoom: (roomId: string) => void;
        onDeleteRoom: (roomId: string) => void;
    }) => (
        <div>
            <p data-testid="sidebar">
                {rooms.map((room) => room.name).join("|")}
            </p>
            <p data-testid="active-sidebar-room">{activeRoom ?? "none"}</p>
            {rooms[0] && (
                <button
                    type="button"
                    data-testid="delete-active-room"
                    onClick={() => onDeleteRoom(rooms[0]._id)}
                >
                    excluir
                </button>
            )}
            {rooms.map((room) => (
                <span key={room._id}>
                    <button
                        type="button"
                        data-testid={`select-${room._id}`}
                        onClick={() => onSelectRoom(room._id)}
                    >
                        abrir {room._id}
                    </button>
                    <button
                        type="button"
                        data-testid={`delete-${room._id}`}
                        onClick={() => onDeleteRoom(room._id)}
                    >
                        excluir {room._id}
                    </button>
                </span>
            ))}
        </div>
    ),
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;
const apiPostMock = api.post as unknown as ReturnType<typeof vi.fn>;
const apiPatchMock = api.patch as unknown as ReturnType<typeof vi.fn>;
const apiDeleteMock = api.delete as unknown as ReturnType<typeof vi.fn>;

const caiqueRoom = {
    _id: "room-caique",
    name: "caique",
    description: "",
    type: "direct",
    participants: [{ _id: "caique", name: "caique" }],
} as unknown as Room;

const nadsonRoom = {
    _id: "room-nadson",
    name: "Nadson Oliveira",
    description: "",
    type: "direct",
    participants: [{ _id: "nadson", name: "Nadson Oliveira" }],
} as unknown as Room;

function makePreferences(
    overrides: Partial<ConversationPreferencesPayload> = {},
): ConversationPreferencesPayload {
    return {
        pinned: false,
        muted: false,
        archived: false,
        markedUnread: false,
        ...overrides,
    };
}

function makeRoom(
    overrides: Partial<Omit<Room, "preferences">> & {
        preferences?: Partial<ConversationPreferencesPayload>;
    } = {},
): Room {
    const { preferences, ...rest } = overrides;
    return {
        _id: "room-a",
        name: "Sala A",
        description: "",
        type: "group",
        participants: [{ _id: "me", name: "Eu" }],
        lastMessageAt: "2026-01-01T00:00:00.000Z",
        ...rest,
        preferences: makePreferences(preferences),
        revision: rest.revision ?? 1,
        unreadCount: rest.unreadCount ?? 0,
        mentionUnreadCount: rest.mentionUnreadCount ?? 0,
    } as Room;
}

function makeState(
    roomId: string,
    overrides: {
        preferences?: Partial<ConversationPreferencesPayload>;
        unreadCount?: number;
        mentionUnreadCount?: number;
        revision?: number;
    } = {},
) {
    return {
        roomId,
        preferences: makePreferences(overrides.preferences),
        unreadCount: overrides.unreadCount ?? 0,
        mentionUnreadCount: overrides.mentionUnreadCount ?? 0,
        revision: overrides.revision ?? 10,
    };
}

let roomsContext!: RoomsContextType;
let locationHistory: string[] = [];

function ContextCapture() {
    const context = useRooms();
    useEffect(() => {
        roomsContext = context;
    });
    return null;
}

function LocationProbe() {
    const location = useLocation();
    useEffect(() => {
        const previous = locationHistory[locationHistory.length - 1];
        if (previous !== location.pathname) {
            locationHistory.push(location.pathname);
        }
    }, [location.pathname]);
    return <p data-testid="location">{location.pathname}</p>;
}

function NavControls() {
    const navigate = useNavigate();
    return (
        <div>
            <button
                type="button"
                data-testid="go-outside"
                onClick={() => navigate("/outside")}
            >
                sair do chat
            </button>
            <button
                type="button"
                data-testid="go-chat"
                onClick={() => navigate("/chat")}
            >
                ir para chat
            </button>
        </div>
    );
}

function renderChat(entry: string, options: { strict?: boolean } = {}) {
    const tree = (
        <MemoryRouter initialEntries={[entry]}>
            <RoomsProvider>
                <ContextCapture />
                <NavControls />
                <Routes>
                    <Route path="/chat/:roomId" element={<ChatPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route
                        path="/outside"
                        element={<p data-testid="outside">fora</p>}
                    />
                </Routes>
                <LocationProbe />
            </RoomsProvider>
        </MemoryRouter>
    );
    return render(options.strict ? <StrictMode>{tree}</StrictMode> : tree);
}

function emitSocket(event: string, payload?: unknown) {
    act(() => {
        for (const handler of [...(socketHandlers.get(event) ?? [])]) {
            handler(payload);
        }
    });
}

function readCalls(roomId?: string) {
    return apiPostMock.mock.calls.filter(
        ([url]) =>
            typeof url === "string" &&
            (roomId
                ? url === `/rooms/${roomId}/read`
                : /^\/rooms\/[^/]+\/read$/.test(url)),
    );
}

async function settle(ms = 20) {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
    });
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function ChatNavigationHarness() {
    const { rooms, roomsLoading } = useRooms();
    const navigate = useNavigate();

    return (
        <div>
            <span data-testid="rooms-ready">
                {roomsLoading ? "loading" : rooms.length}
            </span>
            <button
                type="button"
                data-testid="open-new-room"
                onClick={() => navigate("/chat/room-nadson")}
            >
                abrir
            </button>
            <Routes>
                <Route path="/chat/:roomId" element={<ChatPage />} />
            </Routes>
        </div>
    );
}

describe("ChatPage", () => {
    beforeEach(() => {
        socketHandlers.clear();
        toastMock.mockReset();
        useNotificationsMock.mockReset();
        locationHistory = [];
        apiGetMock.mockReset();
        apiPostMock.mockReset();
        apiPatchMock.mockReset();
        apiDeleteMock.mockReset();
        apiPostMock.mockImplementation(async (url: string) => {
            const match = /^\/rooms\/([^/]+)\/(read|unread)$/.exec(url);
            if (match) {
                return {
                    data: makeState(match[1], { revision: 0 }),
                };
            }
            if (/^\/rooms\/[^/]+\/leave$/.test(url)) {
                return { data: { _id: url.split("/")[2] } };
            }
            throw new Error(`Unexpected POST ${url}`);
        });
        apiPatchMock.mockImplementation(async (url: string) => {
            const match = /^\/rooms\/([^/]+)\/preferences$/.exec(url);
            if (match) {
                return { data: makeState(match[1], { revision: 0 }) };
            }
            throw new Error(`Unexpected PATCH ${url}`);
        });
        apiDeleteMock.mockResolvedValue({ data: {} });
    });

    it("recarrega as salas e abre a conversa criada fora do cache", async () => {
        apiGetMock
            .mockResolvedValueOnce({ data: [caiqueRoom] })
            .mockResolvedValue({ data: [caiqueRoom, nadsonRoom] });

        renderChat("/chat/room-nadson");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Nadson Oliveira",
            ),
        );
        expect(screen.getByTestId("sidebar")).toHaveTextContent(
            "caique|Nadson Oliveira",
        );
        expect(apiGetMock).toHaveBeenCalledTimes(2);
        expect(useNotificationsMock).not.toHaveBeenCalled();
    });

    it("abre a conversa criada fora do cache mesmo com efeitos duplicados", async () => {
        let roomCreated = false;
        apiGetMock.mockImplementation(async () => ({
            data: roomCreated ? [caiqueRoom, nadsonRoom] : [caiqueRoom],
        }));

        render(
            <StrictMode>
                <MemoryRouter initialEntries={["/"]}>
                    <RoomsProvider>
                        <ChatNavigationHarness />
                        <LocationProbe />
                    </RoomsProvider>
                </MemoryRouter>
            </StrictMode>,
        );

        await waitFor(() =>
            expect(screen.getByTestId("rooms-ready")).toHaveTextContent("1"),
        );

        roomCreated = true;
        fireEvent.click(screen.getByTestId("open-new-room"));

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Nadson Oliveira",
            ),
        );
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-nadson",
        );
    });

    it("não recarrega as salas quando a conversa já está no cache", async () => {
        apiGetMock.mockResolvedValue({ data: [caiqueRoom] });

        renderChat("/chat/room-caique");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "caique",
            ),
        );
        expect(apiGetMock).toHaveBeenCalledTimes(1);
    });

    it("redireciona para a conversa mais recente quando a sala da URL não existe", async () => {
        apiGetMock.mockImplementation(async () => ({
            data: [caiqueRoom, nadsonRoom],
        }));

        renderChat("/chat/room-apagada");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "caique",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-caique",
            ),
        );
    });

    it("mantém a URL quando a recarga das salas falha", async () => {
        apiGetMock
            .mockResolvedValueOnce({ data: [caiqueRoom] })
            .mockRejectedValueOnce(new Error("network"));

        renderChat("/chat/room-desconhecida");

        await waitFor(() =>
            expect(screen.getByTestId("sidebar")).toHaveTextContent("caique"),
        );
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-desconhecida",
        );
    });

    it("excluir a conversa ativa abre a próxima sem recarregar as salas", async () => {
        apiGetMock.mockImplementation(async () => ({
            data: [caiqueRoom, nadsonRoom],
        }));

        renderChat("/chat/room-caique");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "caique",
            ),
        );

        fireEvent.click(screen.getByTestId("delete-active-room"));

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Nadson Oliveira",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-nadson",
            ),
        );
        expect(apiDeleteMock).toHaveBeenCalledWith("/rooms/room-caique");
        expect(apiGetMock).toHaveBeenCalledTimes(1);
    });

    it("solicita leitura uma única vez ao abrir sala válida, mesmo com rerenders e refetch", async () => {
        const room = makeRoom({
            _id: "room-a",
            name: "Sala A",
            revision: 1,
            unreadCount: 3,
            mentionUnreadCount: 1,
            preferences: { markedUnread: true },
        });
        apiGetMock.mockResolvedValue({ data: [room] });

        renderChat("/chat/room-a");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));

        emitSocket(
            "conversation:updated",
            makeState("room-a", {
                revision: 2,
                unreadCount: 5,
                mentionUnreadCount: 2,
                preferences: { pinned: true, markedUnread: true },
            }),
        );
        expect(roomsContext.rooms[0]).toMatchObject({
            unreadCount: 5,
            mentionUnreadCount: 2,
            preferences: { pinned: true },
        });

        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-a",
                    name: "Sala A",
                    revision: 2,
                    unreadCount: 5,
                    mentionUnreadCount: 2,
                    preferences: { pinned: true, markedUnread: true },
                }),
            ],
        });
        act(() => {
            window.dispatchEvent(new Event("focus"));
        });
        await waitFor(() => expect(apiGetMock).toHaveBeenCalledTimes(2));
        await settle();

        expect(readCalls("room-a")).toHaveLength(1);
        expect(toastMock).not.toHaveBeenCalled();
    });

    it("não duplica leitura no StrictMode", async () => {
        apiGetMock.mockResolvedValue({
            data: [makeRoom({ _id: "room-a", name: "Sala A" })],
        });

        renderChat("/chat/room-a", { strict: true });

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await settle();

        expect(readCalls("room-a")).toHaveLength(1);
    });

    it("cria nova ativação ao alternar A para B e voltar para A", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-a", name: "Sala A" }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));

        fireEvent.click(screen.getByTestId("select-room-b"));
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala B",
            ),
        );
        await waitFor(() => expect(readCalls("room-b")).toHaveLength(1));

        fireEvent.click(screen.getByTestId("select-room-a"));
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(2));
        expect(readCalls("room-b")).toHaveLength(1);
    });

    it("falha de leitura não repete na ativação, não limpa estado e permite retry posterior", async () => {
        let roomAAttempts = 0;
        apiPostMock.mockImplementation(async (url: string) => {
            const match = /^\/rooms\/([^/]+)\/read$/.exec(url);
            if (!match) throw new Error(`Unexpected POST ${url}`);
            if (match[1] === "room-a") {
                roomAAttempts += 1;
                if (roomAAttempts === 1) throw new Error("falha");
            }
            return { data: makeState(match[1], { revision: 0 }) };
        });
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-a",
                    name: "Sala A",
                    revision: 4,
                    unreadCount: 3,
                    mentionUnreadCount: 1,
                    preferences: { markedUnread: true },
                }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() =>
            expect(toastMock).toHaveBeenCalledWith({
                type: "error",
                message: i18n.t("chat:readSync.error"),
            }),
        );
        expect(readCalls("room-a")).toHaveLength(1);
        expect(roomsContext.rooms[0]).toMatchObject({
            revision: 4,
            unreadCount: 3,
            mentionUnreadCount: 1,
            preferences: { markedUnread: true },
        });

        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-a",
                    name: "Sala A",
                    revision: 4,
                    unreadCount: 0,
                    mentionUnreadCount: 0,
                    preferences: { markedUnread: true },
                }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });
        act(() => {
            window.dispatchEvent(new Event("focus"));
        });
        await waitFor(() => expect(apiGetMock).toHaveBeenCalledTimes(2));
        await waitFor(() =>
            expect(roomsContext.rooms[0]).toMatchObject({
                unreadCount: 0,
                mentionUnreadCount: 0,
                preferences: { markedUnread: true },
            }),
        );
        await settle();

        expect(readCalls("room-a")).toHaveLength(1);
        expect(toastMock).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId("select-room-b"));
        await waitFor(() => expect(readCalls("room-b")).toHaveLength(1));
        fireEvent.click(screen.getByTestId("select-room-a"));
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(2));
        expect(toastMock).toHaveBeenCalledTimes(1);
    });

    it("abrir sala arquivada solicita leitura sem desarquivar", async () => {
        apiPostMock.mockResolvedValueOnce({
            data: makeState("room-arch", {
                revision: 5,
                unreadCount: 0,
                mentionUnreadCount: 0,
                preferences: { archived: true, pinned: true },
            }),
        });
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-arch",
                    name: "Arquivada",
                    revision: 4,
                    unreadCount: 2,
                    preferences: { archived: true, pinned: true, markedUnread: true },
                }),
            ],
        });

        renderChat("/chat/room-arch");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Arquivada",
            ),
        );
        await waitFor(() => expect(readCalls("room-arch")).toHaveLength(1));
        await waitFor(() =>
            expect(roomsContext.rooms[0]).toMatchObject({
                revision: 5,
                unreadCount: 0,
                preferences: { archived: true, pinned: true, markedUnread: false },
            }),
        );
        expect(apiPatchMock).not.toHaveBeenCalled();
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-arch",
        );
    });

    it("arquivar a sala aberta não dispara nova leitura e mantém rota ativa", async () => {
        apiPatchMock.mockResolvedValueOnce({
            data: makeState("room-a", {
                revision: 2,
                preferences: { archived: true },
            }),
        });
        apiGetMock.mockResolvedValue({
            data: [makeRoom({ _id: "room-a", name: "Sala A", revision: 1 })],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));

        await act(async () => {
            await roomsContext.setRoomPreferences("room-a", {
                archived: true,
            });
        });
        await waitFor(() =>
            expect(roomsContext.rooms[0]?.preferences?.archived).toBe(true),
        );
        await settle();

        expect(apiPatchMock).toHaveBeenCalledWith(
            "/rooms/room-a/preferences",
            { archived: true },
        );
        expect(readCalls("room-a")).toHaveLength(1);
        expect(roomsContext.activeRoom).toBe("room-a");
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-a",
        );
        expect(screen.getByTestId("chat-window")).toHaveTextContent("Sala A");
    });

    it("rota inválida não lê a sala inexistente e recupera pelo fallback canônico não arquivado", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-archived",
                    name: "Arquivada",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                    preferences: { archived: true },
                }),
                makeRoom({
                    _id: "room-pinned-old",
                    name: "Fixada antiga",
                    lastMessageAt: "2026-01-01T00:00:00.000Z",
                    preferences: { pinned: true },
                }),
                makeRoom({
                    _id: "room-pinned-new",
                    name: "Fixada nova",
                    lastMessageAt: "2026-01-03T00:00:00.000Z",
                    preferences: { pinned: true },
                }),
                makeRoom({
                    _id: "room-recent",
                    name: "Recente",
                    lastMessageAt: "2026-01-05T00:00:00.000Z",
                }),
            ],
        });

        renderChat("/chat/room-missing");

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-pinned-new",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Fixada nova",
            ),
        );
        expect(readCalls("room-missing")).toHaveLength(0);
        expect(readCalls("room-archived")).toHaveLength(0);
        expect(readCalls("room-pinned-new")).toHaveLength(1);
    });

    it("rota inválida com apenas arquivadas vai para /chat e mostra o estado vazio", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-archived",
                    name: "Arquivada",
                    preferences: { archived: true },
                }),
            ],
        });

        renderChat("/chat/room-missing");

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent("/chat"),
        );
        await waitFor(() =>
            expect(
                screen.getByText(i18n.t("chat:page.noRoomsTitle")),
            ).toBeInTheDocument(),
        );
        expect(screen.queryByTestId("chat-window")).not.toBeInTheDocument();
        expect(roomsContext.activeRoom).toBeNull();
        expect(readCalls()).toHaveLength(0);
    });

    it("/chat seleciona a primeira sala ativa em Pinned/Recent sem abrir arquivada", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-archived",
                    name: "Arquivada",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                    preferences: { archived: true, pinned: true },
                }),
                makeRoom({
                    _id: "room-recent",
                    name: "Recente",
                    lastMessageAt: "2026-01-08T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-pinned",
                    name: "Fixada",
                    lastMessageAt: "2026-01-02T00:00:00.000Z",
                    preferences: { pinned: true },
                }),
            ],
        });

        renderChat("/chat");

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Fixada",
            ),
        );
        await waitFor(() => expect(readCalls("room-pinned")).toHaveLength(1));
        await waitFor(() =>
            expect(roomsContext.activeRoom).toBe("room-pinned"),
        );
        expect(readCalls("room-recent")).toHaveLength(0);
        expect(readCalls("room-archived")).toHaveLength(0);
        expect(screen.getByTestId("location")).toHaveTextContent("/chat");
    });

    it("/chat ignora activeRoom obsoleto e resolve a sala canônica antes da leitura", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-b",
                    name: "Sala B",
                    lastMessageAt: "2026-01-05T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-a",
                    name: "Sala A",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                }),
            ],
        });

        renderChat("/chat/room-b");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala B",
            ),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBe("room-b"));
        await waitFor(() => expect(readCalls("room-b")).toHaveLength(1));
        const roomBReadsBeforeNavigation = readCalls("room-b").length;

        fireEvent.click(screen.getByTestId("go-chat"));

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBe("room-a"));
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));
        await settle();

        expect(readCalls("room-b")).toHaveLength(
            roomBReadsBeforeNavigation,
        );
        expect(screen.getByTestId("location")).toHaveTextContent("/chat");
    });

    it("/chat ignora activeRoom obsoleto arquivado e lê apenas a sala canônica ativa", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-b",
                    name: "Sala B",
                    revision: 1,
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-a",
                    name: "Sala A",
                    revision: 1,
                    lastMessageAt: "2026-01-05T00:00:00.000Z",
                }),
            ],
        });

        renderChat("/chat/room-b");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala B",
            ),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBe("room-b"));
        await waitFor(() => expect(readCalls("room-b")).toHaveLength(1));
        const roomBReadsBeforeNavigation = readCalls("room-b").length;

        emitSocket(
            "conversation:updated",
            makeState("room-b", {
                revision: 2,
                preferences: { archived: true },
            }),
        );
        await waitFor(() =>
            expect(
                roomsContext.rooms.find((room) => room._id === "room-b")
                    ?.preferences?.archived,
            ).toBe(true),
        );
        expect(screen.getByTestId("chat-window")).toHaveTextContent("Sala B");

        fireEvent.click(screen.getByTestId("go-chat"));

        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBe("room-a"));
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));
        await settle();

        expect(readCalls("room-b")).toHaveLength(
            roomBReadsBeforeNavigation,
        );
        expect(readCalls("room-a")).toHaveLength(1);
        expect(screen.getByTestId("location")).toHaveTextContent("/chat");
    });

    it("/chat com apenas salas arquivadas mostra estado vazio sem ativar ou ler", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-archived-a",
                    name: "Arquivada A",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                    preferences: { archived: true, pinned: true },
                }),
                makeRoom({
                    _id: "room-archived-b",
                    name: "Arquivada B",
                    lastMessageAt: "2026-01-08T00:00:00.000Z",
                    preferences: { archived: true },
                }),
            ],
        });

        renderChat("/chat");

        await waitFor(() =>
            expect(
                screen.getByText(i18n.t("chat:page.noRoomsTitle")),
            ).toBeInTheDocument(),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBeNull());
        await settle();

        expect(screen.queryByTestId("chat-window")).not.toBeInTheDocument();
        expect(screen.getByTestId("active-sidebar-room")).toHaveTextContent(
            "none",
        );
        expect(readCalls()).toHaveLength(0);
        expect(screen.getByTestId("location")).toHaveTextContent("/chat");
    });

    it("remoção da sala ativa escolhe Pinned antes de Recent na ordem canônica", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-active",
                    name: "Ativa",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-pinned-old",
                    name: "Fixada antiga",
                    lastMessageAt: "2026-01-01T00:00:00.000Z",
                    preferences: { pinned: true },
                }),
                makeRoom({
                    _id: "room-pinned-new",
                    name: "Fixada nova",
                    lastMessageAt: "2026-01-03T00:00:00.000Z",
                    preferences: { pinned: true },
                }),
                makeRoom({
                    _id: "room-recent-new",
                    name: "Recente nova",
                    lastMessageAt: "2026-01-08T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-archived",
                    name: "Arquivada",
                    lastMessageAt: "2026-01-12T00:00:00.000Z",
                    preferences: { archived: true },
                }),
            ],
        });

        renderChat("/chat/room-active");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Ativa",
            ),
        );

        fireEvent.click(screen.getByTestId("delete-room-active"));

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-pinned-new",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Fixada nova",
            ),
        );
        expect(apiDeleteMock).toHaveBeenCalledTimes(1);
        expect(apiDeleteMock).toHaveBeenCalledWith("/rooms/room-active");
        expect(readCalls("room-archived")).toHaveLength(0);
        expect(readCalls("room-recent-new")).toHaveLength(0);
    });

    it("remoção da sala ativa com apenas arquivadas restantes vai para /chat vazio", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-active", name: "Ativa" }),
                makeRoom({
                    _id: "room-archived",
                    name: "Arquivada",
                    preferences: { archived: true },
                }),
            ],
        });

        renderChat("/chat/room-active");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Ativa",
            ),
        );

        fireEvent.click(screen.getByTestId("delete-room-active"));

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent("/chat"),
        );
        expect(screen.queryByTestId("chat-window")).not.toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:page.noRoomsTitle")),
        ).toBeInTheDocument();
        await waitFor(() => expect(roomsContext.activeRoom).toBeNull());
        expect(roomsContext.rooms.map((room) => room._id)).toEqual([
            "room-archived",
        ]);
        expect(readCalls("room-archived")).toHaveLength(0);
        expect(apiGetMock).toHaveBeenCalledTimes(1);
    });

    it("remover sala não ativa mantém a rota atual", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-a", name: "Sala A" }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );

        fireEvent.click(screen.getByTestId("delete-room-b"));

        await waitFor(() =>
            expect(roomsContext.rooms.map((room) => room._id)).toEqual([
                "room-a",
            ]),
        );
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-a",
        );
        expect(screen.getByTestId("chat-window")).toHaveTextContent("Sala A");
        expect(readCalls("room-b")).toHaveLength(0);
        expect(apiDeleteMock).toHaveBeenCalledTimes(1);
    });

    it("exclusão via GroupSettings só remove após sucesso e ignora clique duplicado", async () => {
        const deletion = deferred<{ data: Record<string, never> }>();
        apiDeleteMock.mockReturnValueOnce(deletion.promise);
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-a", name: "Sala A" }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );

        fireEvent.click(screen.getByTestId("chat-delete-room"));
        fireEvent.click(screen.getByTestId("chat-delete-room"));

        expect(apiDeleteMock).toHaveBeenCalledTimes(1);
        expect(apiDeleteMock).toHaveBeenCalledWith("/rooms/room-a");
        expect(roomsContext.rooms.map((room) => room._id)).toEqual([
            "room-a",
            "room-b",
        ]);
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-a",
        );

        await act(async () => {
            deletion.resolve({ data: {} });
        });

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-b",
            ),
        );
        expect(roomsContext.rooms.map((room) => room._id)).toEqual(["room-b"]);
    });

    it("falha ao excluir mapeia erro localizado e preserva sala e rota", async () => {
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        apiDeleteMock.mockRejectedValueOnce({
            isAxiosError: true,
            response: {
                data: {
                    error: { code: "FORBIDDEN", message: "raw server detail" },
                },
            },
        });
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-a", name: "Sala A" }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );

        fireEvent.click(screen.getByTestId("delete-room-a"));

        await waitFor(() =>
            expect(toastMock).toHaveBeenCalledWith({
                type: "error",
                message: i18n.t("errors:FORBIDDEN"),
            }),
        );
        expect(roomsContext.rooms.map((room) => room._id)).toEqual([
            "room-a",
            "room-b",
        ]);
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-a",
        );
        expect(screen.getByTestId("chat-window")).toHaveTextContent("Sala A");
        consoleError.mockRestore();
    });

    it("saída de grupo confirmada remove a sala ativa e usa fallback Recent sem arquivada", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-a",
                    name: "Grupo A",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-old",
                    name: "Recente antiga",
                    lastMessageAt: "2026-01-01T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-new",
                    name: "Recente nova",
                    lastMessageAt: "2026-01-05T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-archived",
                    name: "Arquivada",
                    lastMessageAt: "2026-01-12T00:00:00.000Z",
                    preferences: { archived: true },
                }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Grupo A",
            ),
        );

        fireEvent.click(screen.getByTestId("chat-leave-room"));

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-new",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Recente nova",
            ),
        );
        expect(
            apiPostMock.mock.calls.filter(([url]) =>
                String(url).endsWith("/leave"),
            ),
        ).toHaveLength(0);
        expect(readCalls("room-archived")).toHaveLength(0);
        expect(toastMock).not.toHaveBeenCalled();
    });

    it("conversation:removed remoto aplica fallback e sinais duplicados não repetem navegação", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({
                    _id: "room-a",
                    name: "Sala A",
                    lastMessageAt: "2026-01-10T00:00:00.000Z",
                }),
                makeRoom({
                    _id: "room-pinned",
                    name: "Fixada",
                    lastMessageAt: "2026-01-02T00:00:00.000Z",
                    preferences: { pinned: true },
                }),
                makeRoom({
                    _id: "room-recent",
                    name: "Recente",
                    lastMessageAt: "2026-01-08T00:00:00.000Z",
                }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        locationHistory = ["/chat/room-a"];

        emitSocket("conversation:removed", {
            roomId: "room-a",
            reason: "removed",
        });

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-pinned",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Fixada",
            ),
        );
        expect(roomsContext.rooms.map((room) => room._id)).toEqual([
            "room-pinned",
            "room-recent",
        ]);
        expect(toastMock).not.toHaveBeenCalled();
        expect(apiDeleteMock).not.toHaveBeenCalled();
        expect(apiGetMock).toHaveBeenCalledTimes(1);

        emitSocket("conversation:removed", {
            roomId: "room-a",
            reason: "removed",
        });
        emitSocket("room_deleted", "room-a");
        await settle();

        expect(locationHistory).toEqual([
            "/chat/room-a",
            "/chat/room-pinned",
        ]);
        expect(toastMock).not.toHaveBeenCalled();
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-pinned",
        );
    });

    it("room_deleted legado também aplica o fallback ativo", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-a", name: "Sala A" }),
                makeRoom({
                    _id: "room-b",
                    name: "Sala B",
                    lastMessageAt: "2026-01-05T00:00:00.000Z",
                }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );

        emitSocket("room_deleted", "room-a");

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-b",
            ),
        );
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala B",
            ),
        );
        expect(toastMock).not.toHaveBeenCalled();
    });

    it("remoção durante leitura pendente cancela fila e resposta atrasada não ressuscita", async () => {
        const readA = deferred<{ data: ReturnType<typeof makeState> }>();
        apiPostMock.mockImplementation((url: string) => {
            if (url === "/rooms/room-a/read") return readA.promise;
            const match = /^\/rooms\/([^/]+)\/read$/.exec(url);
            if (match) {
                return Promise.resolve({
                    data: makeState(match[1], { revision: 0 }),
                });
            }
            return Promise.reject(new Error(`Unexpected POST ${url}`));
        });
        apiGetMock.mockResolvedValue({
            data: [
                makeRoom({ _id: "room-a", name: "Sala A" }),
                makeRoom({ _id: "room-b", name: "Sala B" }),
            ],
        });

        renderChat("/chat/room-a");
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));

        fireEvent.click(screen.getByTestId("delete-room-a"));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/room-b",
            ),
        );
        expect(roomsContext.rooms.map((room) => room._id)).toEqual(["room-b"]);

        await act(async () => {
            readA.resolve({
                data: makeState("room-a", {
                    revision: 9,
                    unreadCount: 0,
                }),
            });
            await Promise.resolve();
        });
        await settle();

        expect(roomsContext.rooms.map((room) => room._id)).toEqual(["room-b"]);
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/chat/room-b",
        );
        expect(toastMock).not.toHaveBeenCalled();
    });

    it("sair do Chat limpa a sala ativa e voltar cria nova ativação", async () => {
        apiGetMock.mockResolvedValue({
            data: [makeRoom({ _id: "room-a", name: "Sala A" })],
        });

        renderChat("/chat/room-a");
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBe("room-a"));
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(1));

        fireEvent.click(screen.getByTestId("go-outside"));
        await waitFor(() =>
            expect(screen.getByTestId("outside")).toBeInTheDocument(),
        );
        await waitFor(() => expect(roomsContext.activeRoom).toBeNull());

        fireEvent.click(screen.getByTestId("go-chat"));
        await waitFor(() =>
            expect(screen.getByTestId("chat-window")).toHaveTextContent(
                "Sala A",
            ),
        );
        await waitFor(() => expect(readCalls("room-a")).toHaveLength(2));
        expect(roomsContext.activeRoom).toBe("room-a");
    });
});
