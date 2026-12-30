import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { RoomsProvider } from "../../providers/RoomsProvider";
import { useRooms } from "../../hooks/useRooms";
import api from "../../services/api";
import { getCacheEntry, setCacheEntry } from "../../lib/dataCache";
import { AuthContext, type AuthContextType } from "../../contexts/AuthContext";
import { ROOMS_CACHE_VERSION, parseRoomsCache, serializeRoomsCache } from "../../features/chat/conversation/normalize";
import type { RoomsCachePayload } from "../../features/chat/conversation/types";
import type { ConversationStatePayload, Room } from "../../types";

const handlers: Record<string, (...args: unknown[]) => void> = {};

const socket = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        handlers[event] = handler;
    }),
    off: vi.fn(),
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
    useSocket: () => ({ socket, connected: true }),
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;
const apiPostMock = api.post as unknown as ReturnType<typeof vi.fn>;
const apiPatchMock = api.patch as unknown as ReturnType<typeof vi.fn>;
const apiDeleteMock = api.delete as unknown as ReturnType<typeof vi.fn>;

const roomA = {
    _id: "r1",
    name: "Ana",
    description: "",
    type: "direct",
    participants: [],
    unreadCount: 2,
} as unknown as Room;

function Probe() {
    const {
        rooms,
        roomsLoading,
        totalUnread,
        activeRoom,
        setActiveRoom,
        requestRoomRead,
        loadRooms,
    } = useRooms();

    return (
        <div>
            <span data-testid="total">{totalUnread}</span>
            <span data-testid="rooms">{rooms.length}</span>
            <span data-testid="loading">{String(roomsLoading)}</span>
            <span data-testid="active">{activeRoom ?? "none"}</span>
            <button type="button" onClick={() => setActiveRoom("r1")}>
                open-r1
            </button>
            <button type="button" onClick={() => void requestRoomRead("r1")}>
                read-r1
            </button>
            <button type="button" onClick={() => void loadRooms()}>
                reload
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

function ScopeHarness({ scope }: { scope: string }) {
    const authValue = {
        user: { _id: scope, name: scope },
    } as unknown as AuthContextType;

    return (
        <AuthContext.Provider value={authValue}>
            <RoomsProvider>
                <Probe />
            </RoomsProvider>
        </AuthContext.Provider>
    );
}

describe("RoomsProvider", () => {
    beforeEach(() => {
        for (const key of Object.keys(handlers)) delete handlers[key];
        socket.on.mockClear();
        socket.off.mockClear();
        apiGetMock.mockReset();
        apiPostMock.mockReset();
        apiPatchMock.mockReset();
        apiDeleteMock.mockReset();
        apiGetMock.mockResolvedValue({ data: [roomA] });
    });

    it("carrega as salas e soma as não lidas", async () => {
        renderProvider();

        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        expect(screen.getByTestId("rooms")).toHaveTextContent("1");
    });

    it("incrementa a contagem ao receber conversation:message de outra sala", async () => {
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
            handlers["conversation:message"]({
                roomId: "r2",
                messageId: "m1",
                sender: { _id: "outro", name: "Outro", avatar: "" },
                preview: "oi",
                createdAt: "2026-01-02T00:00:00.000Z",
                mentionedUserIds: [],
            });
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
            handlers["conversation:message"]({
                roomId: "r1",
                messageId: "m1",
                sender: { _id: "outro", name: "Outro", avatar: "" },
                preview: "oi",
                createdAt: "2026-01-02T00:00:00.000Z",
                mentionedUserIds: [],
            });
        });

        expect(screen.getByTestId("total")).toHaveTextContent("2");
    });

    it("solicita leitura ao servidor sem limpar contagens otimisticamente", async () => {
        let resolveRead!: (value: { data: ConversationStatePayload }) => void;
        apiPostMock.mockReturnValueOnce(
            new Promise<{ data: ConversationStatePayload }>((resolve) => {
                resolveRead = resolve;
            }),
        );

        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );

        act(() => {
            screen.getByRole("button", { name: "read-r1" }).click();
        });

        expect(apiPostMock).toHaveBeenCalledWith("/rooms/r1/read");
        expect(screen.getByTestId("total")).toHaveTextContent("2");

        await act(async () => {
            resolveRead({
                data: {
                    roomId: "r1",
                    preferences: {
                        pinned: false,
                        muted: false,
                        archived: false,
                        markedUnread: false,
                    },
                    unreadCount: 0,
                    mentionUnreadCount: 0,
                    revision: 1,
                },
            });
        });

        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("0"),
        );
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

    it("persiste o snapshot autoritativo normalizado após GET bem-sucedido", async () => {
        renderProvider();

        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );

        const cache = getCacheEntry<RoomsCachePayload>("anonymous", "rooms");
        expect(cache?.data).toEqual({
            version: ROOMS_CACHE_VERSION,
            records: [
                {
                    roomId: "r1",
                    base: {
                        _id: "r1",
                        name: "Ana",
                        description: "",
                        type: "direct",
                        participants: [],
                    },
                    confirmed: {
                        preferences: {
                            pinned: false,
                            muted: false,
                            archived: false,
                            markedUnread: false,
                        },
                        unreadCount: 2,
                        mentionUnreadCount: 0,
                        revision: 0,
                    },
                    initialized: true,
                    appliedRevision: 0,
                },
            ],
        });
    });

    it("não sobrescreve o cache enquanto o read está pendente", async () => {
        let resolveRead!: (value: { data: ConversationStatePayload }) => void;
        apiPostMock.mockReturnValueOnce(
            new Promise<{ data: ConversationStatePayload }>((resolve) => {
                resolveRead = resolve;
            }),
        );

        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        const cachedBefore = getCacheEntry<RoomsCachePayload>(
            "anonymous",
            "rooms",
        );

        act(() => {
            screen.getByRole("button", { name: "read-r1" }).click();
        });

        expect(screen.getByTestId("total")).toHaveTextContent("2");
        expect(getCacheEntry("anonymous", "rooms")).toBe(cachedBefore);
        expect(cachedBefore?.data.records[0].confirmed.unreadCount).toBe(2);

        await act(async () => {
            resolveRead({
                data: {
                    roomId: "r1",
                    preferences: {
                        pinned: false,
                        muted: false,
                        archived: false,
                        markedUnread: false,
                    },
                    unreadCount: 0,
                    mentionUnreadCount: 0,
                    revision: 1,
                },
            });
        });
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("0"),
        );
    });

    it("não sobrescreve o cache com incremento local de conversation:message", async () => {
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
        const cachedBefore = getCacheEntry<RoomsCachePayload>(
            "anonymous",
            "rooms",
        );

        act(() => {
            handlers["conversation:message"]({
                roomId: "r2",
                messageId: "m1",
                sender: { _id: "outro", name: "Outro", avatar: "" },
                preview: "oi",
                createdAt: "2026-01-02T00:00:00.000Z",
                mentionedUserIds: [],
            });
        });

        expect(screen.getByTestId("total")).toHaveTextContent("3");
        expect(apiGetMock).toHaveBeenCalledTimes(1);
        expect(getCacheEntry("anonymous", "rooms")).toBe(cachedBefore);
        expect(
            cachedBefore?.data.records.map((record) => [
                record.roomId,
                record.confirmed.unreadCount,
            ]),
        ).toEqual([
            ["r1", 2],
            ["r2", 0],
        ]);
    });

    it("não sobrescreve o cache com incremento local de menção em conversation:message", async () => {
        renderSelectorProvider();
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        const cachedBefore = getCacheEntry<RoomsCachePayload>(
            "anonymous",
            "rooms",
        );

        act(() => {
            handlers["conversation:message"]({
                roomId: "r1",
                messageId: "m1",
                sender: { _id: "outro", name: "Outro", avatar: "" },
                preview: "oi",
                createdAt: "2026-01-02T00:00:00.000Z",
                mentionedUserIds: ["me"],
            });
        });

        expect(screen.getByTestId("mentions")).toHaveTextContent('{"r1":1}');
        expect(getCacheEntry("anonymous", "rooms")).toBe(cachedBefore);
        expect(cachedBefore?.data.records[0].confirmed.mentionUnreadCount).toBe(
            0,
        );
    });

    it("isola o cache entre escopos de autenticação", async () => {
        const roomUserA = { ...roomA, _id: "room-a", name: "A" };
        const roomUserB = {
            ...roomA,
            _id: "room-b",
            name: "B",
            unreadCount: 3,
        };
        apiGetMock.mockResolvedValueOnce({ data: [roomUserA] });

        const { rerender } = render(<ScopeHarness scope="user-a" />);
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        const cachedUserA = getCacheEntry<RoomsCachePayload>(
            "user-a",
            "rooms",
        );
        expect(cachedUserA?.data.records[0].roomId).toBe("room-a");
        expect(getCacheEntry("user-b", "rooms")).toBeUndefined();

        let resolveUserB!: (value: { data: unknown[] }) => void;
        apiGetMock.mockReturnValueOnce(
            new Promise<{ data: unknown[] }>((resolve) => {
                resolveUserB = resolve;
            }),
        );
        rerender(<ScopeHarness scope="user-b" />);

        await waitFor(() => expect(apiGetMock).toHaveBeenCalledTimes(2));
        expect(getCacheEntry("user-b", "rooms")).toBeUndefined();
        expect(getCacheEntry("user-a", "rooms")).toBe(cachedUserA);

        await act(async () => {
            resolveUserB({ data: [roomUserB] });
        });

        await waitFor(() =>
            expect(
                getCacheEntry<RoomsCachePayload>("user-b", "rooms")?.data
                    .records[0].roomId,
            ).toBe("room-b"),
        );
        expect(getCacheEntry("user-a", "rooms")).toBe(cachedUserA);
        expect(cachedUserA?.data.records[0].roomId).toBe("room-a");
    });

    it.each([
        ["rejeitado", () => Promise.reject(new Error("network"))],
        [
            "inválido",
            () => Promise.resolve({ data: [roomA, { _id: "broken" }] }),
        ],
    ])(
        "não persiste cache quando o GET inicial é %s",
        async (_label, response) => {
            apiGetMock.mockImplementationOnce(response);

            renderProvider();

            await waitFor(() =>
                expect(screen.getByTestId("loading")).toHaveTextContent(
                    "false",
                ),
            );
            expect(apiGetMock).toHaveBeenCalledWith("/rooms");
            expect(getCacheEntry("anonymous", "rooms")).toBeUndefined();
        },
    );

    it("preserva o cache confirmado quando um GET posterior falha ou retorna inválido", async () => {
        renderProvider();
        await waitFor(() =>
            expect(screen.getByTestId("total")).toHaveTextContent("2"),
        );
        const cachedBefore = getCacheEntry<RoomsCachePayload>(
            "anonymous",
            "rooms",
        );

        apiGetMock.mockRejectedValueOnce(new Error("network"));
        await act(async () => {
            screen.getByRole("button", { name: "reload" }).click();
            await Promise.resolve();
        });
        expect(getCacheEntry("anonymous", "rooms")).toBe(cachedBefore);
        expect(screen.getByTestId("total")).toHaveTextContent("2");

        apiGetMock.mockResolvedValueOnce({
            data: [roomA, { _id: "broken" }],
        });
        await act(async () => {
            screen.getByRole("button", { name: "reload" }).click();
            await Promise.resolve();
        });
        expect(getCacheEntry("anonymous", "rooms")).toBe(cachedBefore);
        expect(screen.getByTestId("total")).toHaveTextContent("2");
    });
});
