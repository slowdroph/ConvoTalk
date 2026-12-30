import { useMemo, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import AppLayout from "../../../layouts/AppLayout";
import { AuthContext, type AuthContextType } from "../../../contexts/AuthContext";
import {
    SocketContext,
    type SocketContextType,
} from "../../../contexts/SocketContext";
import { ToastContext } from "../../../contexts/ToastContext";
import { useRooms } from "../../../hooks/useRooms";
import api from "../../../services/api";
import i18n from "../../../i18n";
import type { ConversationMessageEvent, Room, User } from "../../../types";

const { showToastMock, playSoundMock } = vi.hoisted(() => ({
    showToastMock: vi.fn(),
    playSoundMock: vi.fn(async () => {}),
}));

vi.mock("../../../utils/sound", () => ({
    playNotificationSound: playSoundMock,
}));

vi.mock("../../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}));

type Handler = (...args: unknown[]) => unknown;

const handlers = new Map<string, Set<Handler>>();

const socketOn = vi.fn((event: string, handler: Handler) => {
    const set = handlers.get(event) ?? new Set<Handler>();
    set.add(handler);
    handlers.set(event, set);
});

const socketOff = vi.fn((event: string, handler: Handler) => {
    const set = handlers.get(event);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) handlers.delete(event);
});

const fakeSocket = {
    on: socketOn,
    off: socketOff,
    emit: vi.fn(),
    connected: true,
};

const socketContextValue: SocketContextType = {
    socket: fakeSocket as unknown as Socket,
    onlineUsers: [],
    connected: true,
    reconnecting: false,
    reconnectAttempt: 0,
    hasConnectedOnce: true,
};

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;
const apiPostMock = api.post as unknown as ReturnType<typeof vi.fn>;
const apiPatchMock = api.patch as unknown as ReturnType<typeof vi.fn>;
const apiDeleteMock = api.delete as unknown as ReturnType<typeof vi.fn>;

const USER_A = { _id: "user-a", name: "Ana", verified: true } as unknown as User;
const USER_B = { _id: "user-b", name: "Bia", verified: true } as unknown as User;

const originalHidden = Object.getOwnPropertyDescriptor(document, "hidden");
const originalNotification = Object.getOwnPropertyDescriptor(
    window,
    "Notification",
);

let notificationMock: ReturnType<typeof vi.fn> & { permission: string };

function setHidden(value: boolean) {
    Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => value,
    });
}

function setNotification(permission = "granted") {
    notificationMock = Object.assign(
        vi.fn(function NotificationMock() {}),
        { permission },
    );
    Object.defineProperty(window, "Notification", {
        configurable: true,
        writable: true,
        value: notificationMock,
    });
}

function makeRoom(
    overrides: Partial<Omit<Room, "preferences">> & {
        preferences?: Partial<Room["preferences"]>;
    } = {},
): Room {
    const { preferences, ...rest } = overrides;
    return {
        _id: "r1",
        name: "Sala 1",
        description: "",
        type: "group",
        participants: [],
        lastMessageAt: "2026-01-01T00:00:00.000Z",
        lastMessagePreview: "inicial",
        ...rest,
        preferences: {
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
            ...preferences,
        },
        revision: rest.revision ?? 1,
        unreadCount: rest.unreadCount ?? 0,
        mentionUnreadCount: rest.mentionUnreadCount ?? 0,
    } as Room;
}

function conversationMessage(
    overrides: Partial<ConversationMessageEvent> = {},
): ConversationMessageEvent {
    return {
        roomId: "r1",
        messageId: "m1",
        sender: { _id: "other", name: "Outro", avatar: "" },
        preview: "Olá",
        createdAt: "2026-01-02T00:00:00.000Z",
        mentionedUserIds: [],
        ...overrides,
    };
}

function mentionPayload(overrides: Record<string, unknown> = {}) {
    return {
        roomId: "r1",
        messageId: "m1",
        sender: { _id: "other", name: "Outro" },
        content: "Te marcaram",
        createdAt: "2026-01-02T00:00:00.000Z",
        ...overrides,
    };
}

function useRoomsApi(rooms: Room[]) {
    apiGetMock.mockImplementation(async (url: string) => {
        if (url === "/rooms") return { data: rooms };
        if (url === "/friends/requests") return { data: { requests: [] } };
        throw new Error(`Unexpected GET ${url}`);
    });
}

function AuthHarness({
    user,
    children,
}: {
    user: User | null;
    children: ReactNode;
}) {
    const value = useMemo<AuthContextType>(
        () =>
            ({
                user,
                token: user ? "token" : null,
                login: vi.fn(),
                register: vi.fn(),
                updateUser: vi.fn(),
                refreshUser: vi.fn(async () => {}),
                setMessageQuota: vi.fn(),
                logout: vi.fn(async () => {}),
                loading: false,
            }) as AuthContextType,
        [user],
    );

    return (
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    );
}

function RoomsProbe() {
    const { rooms, totalUnread } = useRooms();
    return (
        <div>
            <p data-testid="total-unread">{totalUnread}</p>
            {rooms.map((room) => (
                <p key={room._id} data-testid={`room-${room._id}`}>
                    {`${room._id}:${room.lastMessagePreview ?? ""}:${
                        room.unreadCount ?? 0
                    }:${room.mentionUnreadCount ?? 0}:${String(
                        Boolean(room.preferences?.muted),
                    )}`}
                </p>
            ))}
        </div>
    );
}

function RouteView({ label }: { label: string }) {
    return (
        <div>
            <p data-testid="route-view">{label}</p>
            <Link
                data-testid="nav-link"
                to={label === "friends" ? "/chat" : "/friends"}
            >
                {label === "friends" ? "go-chat" : "go-friends"}
            </Link>
            <RoomsProbe />
        </div>
    );
}

function renderShell({
    user = USER_A,
    initialEntry = "/friends",
}: {
    user?: User | null;
    initialEntry?: string;
} = {}) {
    return (
        <AuthHarness user={user}>
            <SocketContext.Provider value={socketContextValue}>
                <ToastContext.Provider value={{ showToast: showToastMock }}>
                    <MemoryRouter initialEntries={[initialEntry]}>
                        <Routes>
                            <Route element={<AppLayout />}>
                                <Route
                                    path="/friends"
                                    element={<RouteView label="friends" />}
                                />
                                <Route
                                    path="/chat"
                                    element={<RouteView label="chat" />}
                                />
                            </Route>
                        </Routes>
                    </MemoryRouter>
                </ToastContext.Provider>
            </SocketContext.Provider>
        </AuthHarness>
    );
}

async function waitForRooms(roomIds: string[] = ["r1"]) {
    await waitFor(() => {
        for (const roomId of roomIds) {
            expect(
                screen.getByTestId(`room-${roomId}`),
            ).toBeInTheDocument();
        }
    });
}

async function emitSocket(event: string, payload: unknown) {
    const current = [...(handlers.get(event) ?? [])];
    await act(async () => {
        await Promise.all(
            current.map((handler) => Promise.resolve(handler(payload))),
        );
    });
}

beforeEach(() => {
    handlers.clear();
    socketOn.mockReset();
    socketOff.mockReset();
    fakeSocket.emit.mockReset();
    socketOn.mockImplementation((event: string, handler: Handler) => {
        const set = handlers.get(event) ?? new Set<Handler>();
        set.add(handler);
        handlers.set(event, set);
    });
    socketOff.mockImplementation((event: string, handler: Handler) => {
        const set = handlers.get(event);
        if (!set) return;
        set.delete(handler);
        if (set.size === 0) handlers.delete(event);
    });
    showToastMock.mockReset();
    playSoundMock.mockReset();
    apiGetMock.mockReset();
    apiPostMock.mockReset();
    apiPatchMock.mockReset();
    apiDeleteMock.mockReset();
    document.title = "ConvoTalk";
    setHidden(false);
    setNotification("granted");
});

afterEach(() => {
    if (originalHidden) {
        Object.defineProperty(document, "hidden", originalHidden);
    } else {
        Reflect.deleteProperty(document, "hidden");
    }
    if (originalNotification) {
        Object.defineProperty(window, "Notification", originalNotification);
    } else {
        Reflect.deleteProperty(window, "Notification");
    }
});

describe("NotificationBridge no shell autenticado", () => {
    it("monta um único bridge no AppLayout e notifica em rota fora do Chat", async () => {
        useRoomsApi([makeRoom()]);
        render(renderShell());
        await waitForRooms();

        expect(handlers.get("conversation:message")).toHaveLength(2);
        expect(handlers.get("mention:new")).toHaveLength(1);
        expect(handlers.has("message")).toBe(false);

        await emitSocket("conversation:message", conversationMessage());

        expect(showToastMock).toHaveBeenCalledWith({
            title: "Outro",
            message: "Olá",
        });
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(notificationMock).not.toHaveBeenCalled();
        expect(document.title).toBe("(1) ConvoTalk");
        expect(screen.getByTestId("route-view")).toHaveTextContent("friends");
        expect(screen.getByTestId("total-unread")).toHaveTextContent("1");
    });

    it("não duplica listeners nem notificações ao navegar entre Chat e Friends", async () => {
        useRoomsApi([makeRoom()]);
        render(renderShell());
        await waitForRooms();

        const onCallsAfterMount = socketOn.mock.calls.length;
        expect(socketOff).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("nav-link"));
        await waitFor(() =>
            expect(screen.getByTestId("route-view")).toHaveTextContent(
                "chat",
            ),
        );
        expect(socketOn.mock.calls.length).toBe(onCallsAfterMount);
        expect(socketOff).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("nav-link"));
        await waitFor(() =>
            expect(screen.getByTestId("route-view")).toHaveTextContent(
                "friends",
            ),
        );
        expect(socketOn.mock.calls.length).toBe(onCallsAfterMount);
        expect(handlers.get("conversation:message")).toHaveLength(2);
        expect(handlers.get("mention:new")).toHaveLength(1);

        await emitSocket(
            "conversation:message",
            conversationMessage({ messageId: "m-nav" }),
        );
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);
    });

    it("silencia notificações em sala muda sem alterar estado ou contadores", async () => {
        useRoomsApi([
            makeRoom({
                preferences: { muted: true },
                unreadCount: 2,
                mentionUnreadCount: 0,
                lastMessagePreview: "inicial",
            }),
        ]);
        render(renderShell());
        await waitForRooms();
        setHidden(true);

        await emitSocket(
            "conversation:message",
            conversationMessage({
                messageId: "m-muted-1",
                preview: "silenciosa",
            }),
        );
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(notificationMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");
        await waitFor(() =>
            expect(screen.getByTestId("room-r1")).toHaveTextContent(
                "r1:silenciosa:3:0:true",
            ),
        );

        await emitSocket(
            "conversation:message",
            conversationMessage({
                messageId: "m-muted-2",
                preview: "silenciosa 2",
                createdAt: "2026-01-02T00:01:00.000Z",
                mentionedUserIds: ["user-a"],
            }),
        );
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(notificationMock).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(screen.getByTestId("room-r1")).toHaveTextContent(
                "r1:silenciosa 2:4:1:true",
            ),
        );

        await emitSocket(
            "mention:new",
            mentionPayload({
                messageId: "m-muted-mention",
                roomId: "r1",
                content: "Te marcaram",
            }),
        );
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(notificationMock).not.toHaveBeenCalled();
        expect(screen.getByTestId("room-r1")).toHaveTextContent(
            "r1:silenciosa 2:4:1:true",
        );
        expect(apiPostMock).not.toHaveBeenCalled();
        expect(apiPatchMock).not.toHaveBeenCalled();
        expect(apiDeleteMock).not.toHaveBeenCalled();
    });

    it("suprime o genérico mencionado, entrega uma menção e não altera estado no mention:new", async () => {
        useRoomsApi([makeRoom()]);
        render(renderShell());
        await waitForRooms();

        await emitSocket(
            "conversation:message",
            conversationMessage({
                messageId: "m-mention",
                preview: "mencao",
                mentionedUserIds: ["user-a"],
            }),
        );
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");
        await waitFor(() =>
            expect(screen.getByTestId("room-r1")).toHaveTextContent(
                "r1:mencao:1:1:false",
            ),
        );

        await emitSocket(
            "mention:new",
            mentionPayload({
                messageId: "m-mention",
                roomId: "r1",
                content: "mencao",
            }),
        );
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(showToastMock).toHaveBeenCalledWith({
            title: i18n.t("chat:notifications.mentionTitle", {
                name: "Outro",
            }),
            message: "mencao",
        });
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("ConvoTalk");
        expect(screen.getByTestId("room-r1")).toHaveTextContent(
            "r1:mencao:1:1:false",
        );

        await emitSocket(
            "mention:new",
            mentionPayload({
                messageId: "m-mention",
                roomId: "r1",
                content: "mencao",
            }),
        );
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);
    });

    it("limpa listeners e badge ao trocar de usuário ou sair", async () => {
        useRoomsApi([makeRoom()]);
        const view = render(renderShell());
        await waitForRooms();

        await emitSocket(
            "conversation:message",
            conversationMessage({ messageId: "m-auth" }),
        );
        expect(document.title).toBe("(1) ConvoTalk");
        expect(handlers.get("conversation:message")).toHaveLength(2);

        view.rerender(renderShell({ user: USER_B }));
        expect(document.title).toBe("ConvoTalk");
        expect(handlers.get("conversation:message")).toHaveLength(2);
        expect(handlers.get("mention:new")).toHaveLength(1);

        showToastMock.mockClear();
        playSoundMock.mockClear();
        await emitSocket(
            "conversation:message",
            conversationMessage({ messageId: "m-auth" }),
        );
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("(1) ConvoTalk");

        view.rerender(renderShell({ user: null }));
        expect(document.title).toBe("ConvoTalk");
        expect(handlers.get("conversation:message") ?? new Set()).toHaveLength(
            0,
        );
        expect(handlers.get("mention:new") ?? new Set()).toHaveLength(0);
    });
});
