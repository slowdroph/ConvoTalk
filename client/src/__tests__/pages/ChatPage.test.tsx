import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ChatPage from "../../pages/ChatPage";
import { RoomsProvider } from "../../providers/RoomsProvider";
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
    default: ({ rooms }: { rooms: Room[] }) => (
        <p data-testid="sidebar">
            {rooms.map((room) => room.name).join("|")}
        </p>
    ),
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;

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

function renderChat(entry: string) {
    return render(
        <MemoryRouter initialEntries={[entry]}>
            <RoomsProvider>
                <Routes>
                    <Route path="/chat/:roomId" element={<ChatPage />} />
                </Routes>
            </RoomsProvider>
        </MemoryRouter>,
    );
}

describe("ChatPage", () => {
    beforeEach(() => {
        apiGetMock.mockReset();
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
});
