import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { RoomsProvider } from "../../providers/RoomsProvider";
import { useRooms } from "../../hooks/useRooms";
import api from "../../services/api";
import { getCacheEntry, setCacheEntry } from "../../lib/dataCache";
import { ROOMS_CACHE_VERSION, parseRoomsCache, serializeRoomsCache } from "../../features/chat/conversation/normalize";
import type { RoomsCachePayload } from "../../features/chat/conversation/types";
import type { Message, Room } from "../../types";

const handlers: Record<string, (...args: unknown[]) => void> = {};

const socket = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        handlers[event] = handler;
    }),
    off: vi.fn(),
};

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: { _id: "me", name: "Eu" } }),
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ socket, connected: true }),
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;

const roomA = {
    _id: "r1",
    name: "Ana",
    description: "",
    type: "direct",
    participants: [],
    unreadCount: 2,
} as unknown as Room;

function Probe() {
    const { rooms, totalUnread, activeRoom, setActiveRoom, markRoomRead } =
        useRooms();

    return (
        <div>
            <span data-testid="total">{totalUnread}</span>
            <span data-testid="rooms">{rooms.length}</span>
            <span data-testid="active">{activeRoom ?? "none"}</span>
            <button type="button" onClick={() => setActiveRoom("r1")}>
                open-r1
            </button>
            <button type="button" onClick={() => markRoomRead("r1")}>
                read-r1
            </button>
        </div>
    );
}

function SelectorProbe() {
    const {
        rooms,
        unreadCounts,
        mentionUnreadCounts,
        totalUnread,
        sections,
        archivedUnreadHint,
        isRoomMuted,
    } = useRooms();

    return (
        <div>
            <span data-testid="total">{totalUnread}</span>
            <span data-testid="unread">{JSON.stringify(unreadCounts)}</span>
            <span data-testid="mentions">
                {JSON.stringify(mentionUnreadCounts)}
            </span>
            <span data-testid="pinned">
                {sections.pinned.map((room) => room._id).join(",")}
            </span>
            <span data-testid="recent">
                {sections.recent.map((room) => room._id).join(",")}
            </span>
            <span data-testid="archived">
                {sections.archived.map((room) => room._id).join(",")}
            </span>
            <span data-testid="hint">{String(archivedUnreadHint)}</span>
            <span data-testid="muted">{String(isRoomMuted("r1"))}</span>
            <span data-testid="state">
                {rooms
                    .map(
                        (room) =>
                            `${room._id}:${room.revision}:${room.unreadCount}:${room.mentionUnreadCount}:${JSON.stringify(room.preferences)}`,
                    )
                    .join("|")}
            </span>
        </div>
    );
}

function UpdateProbe() {
    const { rooms, totalUnread, updateRoom } = useRooms();
    const room = rooms.find((item) => item._id === "r1");

    return (
        <div>
            <span data-testid="name">{room?.name}</span>
            <span data-testid="total">{totalUnread}</span>
            <span data-testid="state">
                {JSON.stringify({
                    preferences: room?.preferences,
                    revision: room?.revision,
                    unreadCount: room?.unreadCount,
                    mentionUnreadCount: room?.mentionUnreadCount,
                })}
            </span>
            <button
                type="button"
                onClick={() =>
                    updateRoom({
                        _id: "r1",
                        name: "Atualizada",
                        description: "nova descrição",
                        type: "group",
                        participants: [],
                        preferences: {
                            pinned: false,
                            muted: false,
                            archived: true,
                            markedUnread: false,
                        },
                        revision: 99,
                        unreadCount: 9,
                        mentionUnreadCount: 9,
                    })
                }
            >
                update-r1
            </button>
        </div>
    );
}

function renderProvider() {
    return render(
        <RoomsProvider>
            <Probe />
        </RoomsProvider>,
    );
}

function renderSelectorProvider() {
    return render(
        <RoomsProvider>
            <SelectorProbe />
        </RoomsProvider>,
    );
}

describe("RoomsProvider", () => {
    beforeEach(() => {
        for (const key of Object.keys(handlers)) delete handlers[key];
        socket.on.mockClear();
        socket.off.mockClear();
        apiGetMock.mockReset();
        apiGetMock.mockResolvedValue({ data: [roomA] });
    });

    it("carrega as salas e soma as não lidas", async () => {
        renderProvider();

        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        expect(screen.getByTestId("rooms")).toHaveTextContent("1");
    });

    it("incrementa a contagem ao receber mensagem de outra sala", async () => {
        const roomB = {
            _id: "r2",
            name: "Beto",
            description: "",
            type: "direct",
            participants: [],
        };
        apiGetMock.mockResolvedValue({ data: [roomA, roomB] });

        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );

        act(() => {
            handlers.message({
                room: "r2",
                type: "text",
                sender: { _id: "outro" },
            } as unknown as Message);
        });

        expect(screen.getByTestId("total")).toHaveTextContent("3");
    });

    it("ignora mensagens da sala ativa", async () => {
        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("rooms")).toHaveTextContent("1"),
        );

        act(() => {
            screen.getByRole("button", { name: "open-r1" }).click();
        });

        act(() => {
            handlers.message({
                room: "r1",
                type: "text",
                sender: { _id: "outro" },
            } as unknown as Message);
        });

        expect(screen.getByTestId("total")).toHaveTextContent("2");
    });

    it("zera a contagem ao marcar a sala como lida", async () => {
        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );

        act(() => {
            screen.getByRole("button", { name: "read-r1" }).click();
        });

        expect(screen.getByTestId("total")).toHaveTextContent("0");
    });

    it("remove a sala ao receber room_deleted", async () => {
        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("rooms")).toHaveTextContent("1"),
        );

        act(() => {
            handlers.room_deleted("r1");
        });

        expect(screen.getByTestId("rooms")).toHaveTextContent("0");
        expect(screen.getByTestId("total")).toHaveTextContent("0");
    });

    it("normaliza o GET e deriva contadores, seções e pistas", async () => {
        const roomArchived = {
            _id: "r2",
            name: "Arquivada",
            description: "",
            type: "group",
            participants: [],
            lastMessageAt: "2026-01-03T00:00:00.000Z",
            preferences: {
                pinned: false,
                muted: false,
                archived: true,
                markedUnread: true,
            },
            revision: 1,
            unreadCount: 0,
            mentionUnreadCount: 0,
        };
        const fullRoom = {
            ...roomA,
            lastMessageAt: "2026-01-02T00:00:00.000Z",
            preferences: {
                pinned: true,
                muted: true,
                archived: false,
                markedUnread: false,
            },
            revision: 2,
            unreadCount: 2,
            mentionUnreadCount: 1,
        };
        apiGetMock.mockResolvedValue({
            data: [
                fullRoom,
                roomArchived,
                {
                    _id: "r3",
                    name: "Sem estado",
                    description: "",
                    type: "group",
                    participants: [],
                    lastMessageAt: "2026-01-01T00:00:00.000Z",
                },
            ],
        });

        renderSelectorProvider();

        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        expect(screen.getByTestId("unread")).toHaveTextContent('{"r1":2}');
        expect(screen.getByTestId("mentions")).toHaveTextContent('{"r1":1}');
        expect(screen.getByTestId("pinned")).toHaveTextContent("r1");
        expect(screen.getByTestId("recent")).toHaveTextContent("r3");
        expect(screen.getByTestId("archived")).toHaveTextContent("r2");
        expect(screen.getByTestId("hint")).toHaveTextContent("true");
        expect(screen.getByTestId("muted")).toHaveTextContent("true");
        expect(screen.getByTestId("state")).toHaveTextContent(
            'r1:2:2:1:{"pinned":true,"muted":true,"archived":false,"markedUnread":false}',
        );
        expect(screen.getByTestId("state")).toHaveTextContent(
            'r3:0:0:0:{"pinned":false,"muted":false,"archived":false,"markedUnread":false}',
        );
    });

    it("preserva o estado da conversa ao mesclar campos base em updateRoom", async () => {
        apiGetMock.mockResolvedValue({
            data: [
                {
                    ...roomA,
                    name: "Antes",
                    preferences: {
                        pinned: true,
                        muted: false,
                        archived: false,
                        markedUnread: false,
                    },
                    revision: 3,
                    unreadCount: 2,
                    mentionUnreadCount: 1,
                },
            ],
        });

        render(
            <RoomsProvider>
                <UpdateProbe />
            </RoomsProvider>,
        );

        await waitFor(() =>
            expect(screen.getByTestId("name")).toHaveTextContent("Antes"),
        );
        act(() => {
            screen.getByRole("button", { name: "update-r1" }).click();
        });

        expect(screen.getByTestId("name")).toHaveTextContent("Atualizada");
        expect(screen.getByTestId("total")).toHaveTextContent("2");
        expect(JSON.parse(screen.getByTestId("state").textContent ?? "{}")).toEqual({
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: false,
            },
            revision: 3,
            unreadCount: 2,
            mentionUnreadCount: 1,
        });
    });

    it("normaliza cache legado, renderiza imediatamente e reconcilia com o GET", async () => {
        const legacyRoom = {
            _id: "legacy",
            name: "Legado",
            description: "",
            type: "direct",
            participants: [],
        };
        setCacheEntry("anonymous", "rooms", {
            rooms: [legacyRoom],
            unreadCounts: { legacy: 2 },
            mentionUnreadCounts: { legacy: 1 },
        });

        let resolveGet!: (value: { data: unknown[] }) => void;
        apiGetMock.mockReturnValueOnce(
            new Promise<{ data: unknown[] }>((resolve) => {
                resolveGet = resolve;
            }),
        );

        renderSelectorProvider();

        expect(screen.getByTestId("recent")).toHaveTextContent("legacy");
        expect(screen.getByTestId("total")).toHaveTextContent("2");
        expect(screen.getByTestId("mentions")).toHaveTextContent(
            '{"legacy":1}',
        );

        await waitFor(() => {
            const cache = getCacheEntry<RoomsCachePayload>(
                "anonymous",
                "rooms",
            );
            expect(cache?.data.version).toBe(ROOMS_CACHE_VERSION);
        });

        await act(async () => {
            resolveGet({
                data: [
                    {
                        _id: "server",
                        name: "Servidor",
                        description: "",
                        type: "group",
                        participants: [],
                        unreadCount: 4,
                        mentionUnreadCount: 0,
                    },
                ],
            });
        });

        await waitFor(() =>
            expect(screen.getByTestId("recent")).toHaveTextContent("server"),
        );
        expect(screen.getByTestId("total")).toHaveTextContent("4");
        expect(screen.getByTestId("recent")).not.toHaveTextContent("legacy");

        const cache = getCacheEntry<RoomsCachePayload>("anonymous", "rooms");
        expect(cache?.data).toMatchObject({
            version: ROOMS_CACHE_VERSION,
            records: [
                {
                    roomId: "server",
                    initialized: true,
                    confirmed: {
                        unreadCount: 4,
                        mentionUnreadCount: 0,
                        revision: 0,
                    },
                },
            ],
        });
        expect(Object.keys(cache?.data ?? {}).sort()).toEqual([
            "records",
            "version",
        ]);
        expect(parseRoomsCache(cache?.data)).toEqual(cache?.data.records);
        expect(serializeRoomsCache(cache?.data.records ?? []).version).toBe(
            ROOMS_CACHE_VERSION,
        );
    });

    it("ignora cache corrompido e busca o snapshot autoritativo", async () => {
        setCacheEntry("anonymous", "rooms", { rooms: "corrompido" });

        renderProvider();

        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        expect(screen.getByTestId("rooms")).toHaveTextContent("1");
        expect(apiGetMock).toHaveBeenCalledWith("/rooms");
    });
});
