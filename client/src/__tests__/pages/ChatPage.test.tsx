import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import type { Room } from "../../types";

const socket = {
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    connected: true,
};

vi.mock("../../services/api", () => ({
    default: { get: vi.fn(), delete: vi.fn() },
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: { _id: "me", name: "Eu" } }),
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ socket, connected: true, onlineUsers: [] }),
}));

vi.mock("../../hooks/useNotifications", () => ({
    useNotifications: () => {},
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: vi.fn() }),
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
    default: ({ roomName }: { roomName: string }) => (
        <p data-testid="chat-window">{roomName}</p>
    ),
}));

vi.mock("../../components/Sidebar/Sidebar", () => ({
    default: ({
        rooms,
        onDeleteRoom,
    }: {
        rooms: Room[];
        onDeleteRoom: (roomId: string) => void;
    }) => (
        <div>
            <p data-testid="sidebar">
                {rooms.map((room) => room.name).join("|")}
            </p>
            {rooms[0] && (
                <button
                    type="button"
                    data-testid="delete-active-room"
                    onClick={() => onDeleteRoom(rooms[0]._id)}
                >
                    excluir
                </button>
            )}
        </div>
    ),
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;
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

function LocationProbe() {
    const location = useLocation();
    return <p data-testid="location">{location.pathname}</p>;
}

function renderChat(entry: string) {
    return render(
        <MemoryRouter initialEntries={[entry]}>
            <RoomsProvider>
                <Routes>
                    <Route path="/chat/:roomId" element={<ChatPage />} />
                </Routes>
                <LocationProbe />
            </RoomsProvider>
        </MemoryRouter>,
    );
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
        apiGetMock.mockReset();
        apiDeleteMock.mockReset();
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
});
