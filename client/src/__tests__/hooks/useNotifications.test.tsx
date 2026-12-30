import { StrictMode } from "react";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Socket } from "socket.io-client";
import { useNotifications } from "../../hooks/useNotifications";
import i18n from "../../i18n";
import {
    setBrowserNotificationsEnabled,
    setSoundEnabled,
    setTitleBadgeEnabled,
} from "../../utils/notificationPrefs";

const { showToastMock, playSoundMock } = vi.hoisted(() => ({
    showToastMock: vi.fn(),
    playSoundMock: vi.fn(async () => {}),
}));

vi.mock("../../utils/sound", () => ({
    playNotificationSound: playSoundMock,
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

type Handler = (...args: unknown[]) => unknown;

function createFakeSocket() {
    const handlers: Record<string, Handler[]> = {};
    const socket = {
        on: vi.fn((event: string, handler: Handler) => {
            (handlers[event] ??= []).push(handler);
        }),
        off: vi.fn((event: string, handler: Handler) => {
            handlers[event] = (handlers[event] ?? []).filter(
                (item) => item !== handler,
            );
        }),
        handlers,
        emit: vi.fn(),
    };
    return socket;
}

function legacyMessage(overrides: Record<string, unknown> = {}) {
    return {
        _id: "m1",
        room: "room-1",
        type: "text",
        content: "Olá",
        sender: { _id: "other", name: "Outro", avatar: "", status: "" },
        ...overrides,
    };
}

function conversationMessage(overrides: Record<string, unknown> = {}) {
    return {
        roomId: "room-1",
        messageId: "m1",
        sender: { _id: "other", name: "Outro", avatar: "" },
        preview: "Olá",
        createdAt: "2026-12-30T10:00:00.000Z",
        mentionedUserIds: [],
        ...overrides,
    };
}

function mention(overrides: Record<string, unknown> = {}) {
    return {
        roomId: "room-1",
        content: "Te marcaram",
        sender: { _id: "other", name: "Outro" },
        messageId: "m1",
        ...overrides,
    };
}

const originalHidden = Object.getOwnPropertyDescriptor(
    Document.prototype,
    "hidden",
);
const originalServiceWorker = Object.getOwnPropertyDescriptor(
    navigator,
    "serviceWorker",
);
const originalNotification = Object.getOwnPropertyDescriptor(
    window,
    "Notification",
);

let hidden = false;
let notificationMock: ReturnType<typeof vi.fn> & {
    permission: string;
};

function setHidden(value: boolean) {
    hidden = value;
    Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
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

function setServiceWorker(value: unknown) {
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value,
    });
}

function createDeferredServiceWorker() {
    let resolveReady!: (value: {
        pushManager: { getSubscription: () => Promise<null> };
    }) => void;
    const ready = new Promise<{
        pushManager: { getSubscription: () => Promise<null> };
    }>((resolve) => {
        resolveReady = resolve;
    });
    const getSubscription = vi.fn(async () => null);
    return {
        ready,
        getSubscription,
        resolve: () =>
            resolveReady({ pushManager: { getSubscription } }),
    };
}

function emit(socket: ReturnType<typeof createFakeSocket>, event: string, payload: unknown) {
    const handlers = [...(socket.handlers[event] ?? [])];
    return Promise.all(handlers.map((handler) => handler(payload)));
}

function renderNotifications(
    socket: ReturnType<typeof createFakeSocket> | null,
    user: { _id: string; name: string } | null = { _id: "me", name: "Eu" },
    activeRoomId: string | null = "room-active",
    initialMuted = false,
) {
    return renderHook(
        ({
            active,
            currentUser,
            muted,
        }: {
            active: string | null;
            currentUser: { _id: string; name: string } | null;
            muted: boolean;
        }) =>
            useNotifications(
                socket as unknown as Socket | null,
                currentUser,
                active,
                () => muted,
            ),
        {
            initialProps: {
                active: activeRoomId,
                currentUser: user,
                muted: initialMuted,
            },
        },
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    document.title = "ConvoTalk";
    setHidden(false);
    setNotification("granted");
    setServiceWorker(undefined);
});

afterEach(() => {
    if (originalHidden) {
        Object.defineProperty(Document.prototype, "hidden", originalHidden);
    } else {
        Reflect.deleteProperty(Document.prototype, "hidden");
    }
    if (originalServiceWorker) {
        Object.defineProperty(
            navigator,
            "serviceWorker",
            originalServiceWorker,
        );
    } else {
        Reflect.deleteProperty(navigator, "serviceWorker");
    }
    if (originalNotification) {
        Object.defineProperty(window, "Notification", originalNotification);
    } else {
        Reflect.deleteProperty(window, "Notification");
    }
});

describe("useNotifications", () => {
    it("não registra listeners sem socket ou usuário", () => {
        const empty = createFakeSocket();
        renderNotifications(null);
        renderNotifications(empty, null);
        expect(empty.on).not.toHaveBeenCalled();
    });

    it("consome conversation:message e não registra o evento legado message", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket);

        expect(socket.on).toHaveBeenCalledWith(
            "conversation:message",
            expect.any(Function),
        );
        expect(socket.on).toHaveBeenCalledWith(
            "mention:new",
            expect.any(Function),
        );
        expect(socket.on).not.toHaveBeenCalledWith("message", expect.any(Function));
        expect(socket.handlers.message).toBeUndefined();

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ sender: { _id: "me", name: "Eu", avatar: "" } }),
            );
            await emit(socket, "conversation:message", { roomId: "room-1" });
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ roomId: "room-active" }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();

        const longText = "a".repeat(110);
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "long", preview: longText }),
            );
        });
        expect(showToastMock).toHaveBeenCalledWith({
            title: "Outro",
            message: `${"a".repeat(100)}...`,
        });
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("(1) ConvoTalk");

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m2", preview: "curta" }),
            );
        });
        expect(showToastMock).toHaveBeenLastCalledWith({
            title: "Outro",
            message: "curta",
        });
        expect(document.title).toBe("(2) ConvoTalk");

        act(() => {
            document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(document.title).toBe("ConvoTalk");
    });

    it("suprime sala ativa visível e permite fallback quando a aba está oculta", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-1");

        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();

        setHidden(true);
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({
                    messageId: "m2",
                    preview: "x".repeat(120),
                }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(notificationMock).toHaveBeenCalledWith("Outro", {
            body: `${"x".repeat(100)}...`,
            icon: "/favicon.svg",
            tag: "room-1",
        });
        expect(document.title).toBe("ConvoTalk");
    });

    it("respeita preferências de som e badge desativadas", async () => {
        setSoundEnabled(false);
        setTitleBadgeEnabled(false);
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");
    });

    it("limpa badge e listeners ao trocar de sala ou desmontar sem reassinar", async () => {
        const socket = createFakeSocket();
        const { rerender, unmount } = renderNotifications(socket);
        expect(socket.on).toHaveBeenCalledTimes(2);
        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(document.title).toBe("(1) ConvoTalk");

        rerender({
            active: "room-2",
            currentUser: { _id: "me", name: "Eu" },
            muted: false,
        });
        expect(document.title).toBe("ConvoTalk");
        expect(socket.on).toHaveBeenCalledTimes(2);

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ roomId: "room-3", messageId: "m3" }),
            );
        });
        expect(document.title).toBe("(1) ConvoTalk");

        unmount();
        expect(socket.off).toHaveBeenCalledWith(
            "conversation:message",
            expect.any(Function),
        );
        expect(socket.off).toHaveBeenCalledWith(
            "mention:new",
            expect.any(Function),
        );
        expect(document.title).toBe("ConvoTalk");
        expect(socket.handlers["conversation:message"]).toHaveLength(0);
        expect(socket.handlers["mention:new"]).toHaveLength(0);
    });

    it("nao exibe fallback nativo generico se a aba ficar visivel antes do service worker resolver", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "conversation:message",
                conversationMessage({
                    roomId: "room-1",
                    messageId: "generic-visible",
                }),
            );
            await Promise.resolve();
        });

        setHidden(false);
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("nao exibe fallback nativo generico se a sala ficar ativa antes do service worker resolver", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "conversation:message",
                conversationMessage({
                    roomId: "room-1",
                    messageId: "generic-active",
                }),
            );
            await Promise.resolve();
        });

        rerender({
            active: "room-1",
            currentUser: { _id: "me", name: "Eu" },
            muted: false,
        });
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("nao exibe fallback nativo generico se a sala for silenciada antes do service worker resolver", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "conversation:message",
                conversationMessage({
                    roomId: "room-1",
                    messageId: "generic-muted",
                }),
            );
            await Promise.resolve();
        });

        rerender({
            active: "room-other",
            currentUser: { _id: "me", name: "Eu" },
            muted: true,
        });
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("nao exibe fallback nativo generico se preferencia ou permissao mudarem antes do service worker resolver", async () => {
        setHidden(true);
        setBrowserNotificationsEnabled(true);
        const socket = createFakeSocket();
        renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        const prefServiceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: prefServiceWorker.ready });
        let prefPending!: Promise<unknown>;
        await act(async () => {
            prefPending = emit(
                socket,
                "conversation:message",
                conversationMessage({
                    roomId: "room-1",
                    messageId: "generic-pref",
                }),
            );
            await Promise.resolve();
        });
        setBrowserNotificationsEnabled(false);
        await act(async () => {
            prefServiceWorker.resolve();
            await prefPending;
        });
        expect(notificationMock).not.toHaveBeenCalled();

        setBrowserNotificationsEnabled(true);
        const permissionServiceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: permissionServiceWorker.ready });
        let permissionPending!: Promise<unknown>;
        await act(async () => {
            permissionPending = emit(
                socket,
                "conversation:message",
                conversationMessage({
                    roomId: "room-1",
                    messageId: "generic-permission",
                }),
            );
            await Promise.resolve();
        });
        notificationMock.permission = "denied";
        await act(async () => {
            permissionServiceWorker.resolve();
            await permissionPending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("exibe fallback nativo com service worker resolvido quando as condicoes continuam validas", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "conversation:message",
                conversationMessage({
                    roomId: "room-1",
                    messageId: "generic-valid",
                }),
            );
            await Promise.resolve();
        });
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(serviceWorker.getSubscription).toHaveBeenCalledTimes(1);
        expect(notificationMock).toHaveBeenCalledWith("Outro", {
            body: "Olá",
            icon: "/favicon.svg",
            tag: "room-1",
        });
    });

    it("nao exibe fallback nativo de mencao se a aba ficar visivel antes do service worker resolver", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "mention:new",
                mention({
                    roomId: "room-1",
                    messageId: "mention-visible",
                }),
            );
            await Promise.resolve();
        });

        setHidden(false);
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("nao exibe fallback nativo de mencao se a sala ficar ativa antes do service worker resolver", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "mention:new",
                mention({
                    roomId: "room-1",
                    messageId: "mention-active",
                }),
            );
            await Promise.resolve();
        });

        rerender({
            active: "room-1",
            currentUser: { _id: "me", name: "Eu" },
            muted: false,
        });
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("nao exibe fallback nativo de mencao se a sala for silenciada antes do service worker resolver", async () => {
        setHidden(true);
        const serviceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: serviceWorker.ready });
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        let pending!: Promise<unknown>;
        await act(async () => {
            pending = emit(
                socket,
                "mention:new",
                mention({
                    roomId: "room-1",
                    messageId: "mention-muted",
                }),
            );
            await Promise.resolve();
        });

        rerender({
            active: "room-other",
            currentUser: { _id: "me", name: "Eu" },
            muted: true,
        });
        await act(async () => {
            serviceWorker.resolve();
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("nao exibe fallback nativo de mencao se preferencia ou permissao mudarem antes do service worker resolver", async () => {
        setHidden(true);
        setBrowserNotificationsEnabled(true);
        const socket = createFakeSocket();
        renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        const prefServiceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: prefServiceWorker.ready });
        let prefPending!: Promise<unknown>;
        await act(async () => {
            prefPending = emit(
                socket,
                "mention:new",
                mention({
                    roomId: "room-1",
                    messageId: "mention-pref",
                }),
            );
            await Promise.resolve();
        });
        setBrowserNotificationsEnabled(false);
        await act(async () => {
            prefServiceWorker.resolve();
            await prefPending;
        });
        expect(notificationMock).not.toHaveBeenCalled();

        setBrowserNotificationsEnabled(true);
        const permissionServiceWorker = createDeferredServiceWorker();
        setServiceWorker({ ready: permissionServiceWorker.ready });
        let permissionPending!: Promise<unknown>;
        await act(async () => {
            permissionPending = emit(
                socket,
                "mention:new",
                mention({
                    roomId: "room-1",
                    messageId: "mention-permission",
                }),
            );
            await Promise.resolve();
        });
        notificationMock.permission = "denied";
        await act(async () => {
            permissionServiceWorker.resolve();
            await permissionPending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("usa notificação nativa quando a aba está oculta e não há push ativa", async () => {
        setHidden(true);
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ preview: "x".repeat(120) }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(notificationMock).toHaveBeenCalledWith("Outro", {
            body: `${"x".repeat(100)}...`,
            icon: "/favicon.svg",
            tag: "room-1",
        });
        expect(document.title).toBe("(1) ConvoTalk");
    });

    it("não duplica notificação nativa quando já existe push subscription", async () => {
        setHidden(true);
        const getSubscription = vi.fn(async () => ({ endpoint: "x" }));
        setServiceWorker({
            ready: Promise.resolve({ pushManager: { getSubscription } }),
        });
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(getSubscription).toHaveBeenCalledTimes(1);
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("mostra notificação nativa se a consulta ao service worker falhar", async () => {
        setHidden(true);
        setServiceWorker({ ready: Promise.reject(new Error("sw")) });
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(notificationMock).toHaveBeenCalledTimes(1);
    });

    it("respeita permissão negada e preferência de notificação do navegador", async () => {
        setHidden(true);
        setNotification("denied");
        const socket = createFakeSocket();
        renderNotifications(socket);
        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(notificationMock).not.toHaveBeenCalled();

        setBrowserNotificationsEnabled(false);
        setNotification("granted");
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m2" }),
            );
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("trata menções visíveis, ocultas e sala ativa conforme regras", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-1");

        await act(async () => {
            await emit(socket, "mention:new", mention({ roomId: "room-1" }));
        });
        expect(showToastMock).not.toHaveBeenCalled();

        await act(async () => {
            await emit(
                socket,
                "mention:new",
                mention({
                    roomId: "room-2",
                    messageId: "m-long",
                    content: "m".repeat(130),
                }),
            );
        });
        expect(showToastMock).toHaveBeenCalledWith({
            title: i18n.t("chat:notifications.mentionTitle", {
                name: "Outro",
            }),
            message: `${"m".repeat(100)}...`,
        });
        expect(playSoundMock).toHaveBeenCalledTimes(1);

        setHidden(true);
        await act(async () => {
            await emit(
                socket,
                "mention:new",
                mention({ roomId: "room-2", messageId: "m2" }),
            );
        });
        expect(notificationMock).toHaveBeenCalledWith(
            expect.stringContaining("Outro"),
            {
                body: "Te marcaram",
                icon: "/favicon.svg",
                tag: "mention-room-2",
            },
        );

        await act(async () => {
            await emit(
                socket,
                "mention:new",
                mention({ roomId: "room-1", messageId: "m3" }),
            );
        });
        expect(notificationMock).toHaveBeenCalledWith(
            expect.stringContaining("Outro"),
            {
                body: "Te marcaram",
                icon: "/favicon.svg",
                tag: "mention-room-1",
            },
        );
    });

    it("não duplica notificação nativa de menção com push ativa", async () => {
        setHidden(true);
        setServiceWorker({
            ready: Promise.resolve({
                pushManager: {
                    getSubscription: vi.fn(async () => ({ endpoint: "x" })),
                },
            }),
        });
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await emit(socket, "mention:new", mention());
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("ignora menção própria, duplicada ou de sala silenciada", async () => {
        const socket = createFakeSocket();
        renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-active",
            true,
        );

        await act(async () => {
            await emit(
                socket,
                "mention:new",
                mention({
                    sender: { _id: "me", name: "Eu" },
                    messageId: "self",
                }),
            );
            await emit(
                socket,
                "mention:new",
                mention({ messageId: "muted", roomId: "room-1" }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();

        const unmuted = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-active",
            false,
        );
        await act(async () => {
            await emit(socket, "mention:new", mention({ messageId: "m1" }));
            await emit(socket, "mention:new", mention({ messageId: "m1" }));
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        unmuted.unmount();
    });

    it("silencia notificações de conversa em sala silenciada sem afetar o título", async () => {
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-active",
            true,
        );

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m1" }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");

        rerender({
            active: "room-active",
            currentUser: { _id: "me", name: "Eu" },
            muted: false,
        });
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m2" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("(1) ConvoTalk");
    });

    it("aplica mudanças de sala ativa após a montagem", async () => {
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-other",
        );

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m1", roomId: "room-1" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);

        rerender({
            active: "room-1",
            currentUser: { _id: "me", name: "Eu" },
            muted: false,
        });
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m2", roomId: "room-1" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
    });

    it("suprime genérico mencionado e entrega apenas uma notificação de menção por messageId", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-active");

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({
                    messageId: "m1",
                    mentionedUserIds: ["me"],
                }),
            );
            await emit(socket, "mention:new", mention({ messageId: "m1" }));
            await emit(socket, "mention:new", mention({ messageId: "m1" }));
            await emit(
                socket,
                "conversation:message",
                conversationMessage({
                    messageId: "m1",
                    mentionedUserIds: ["me"],
                }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({
                    messageId: "m2",
                    mentionedUserIds: ["me"],
                }),
            );
            await emit(socket, "mention:new", mention({ messageId: "m2" }));
        });
        expect(showToastMock).toHaveBeenCalledTimes(2);
        expect(playSoundMock).toHaveBeenCalledTimes(2);
    });

    it("não duplica superfícies quando menção e genérico chegam em ordens diferentes", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-active");

        await act(async () => {
            await emit(socket, "mention:new", mention({ messageId: "mention-first" }));
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "mention-first" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "generic-first" }),
            );
            await emit(
                socket,
                "mention:new",
                mention({ messageId: "generic-first" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(2);
        expect(playSoundMock).toHaveBeenCalledTimes(2);
    });

    it("deduplica por messageId independente da ordem entre message legado e conversation:message", async () => {
        const firstSocket = createFakeSocket();
        const first = renderNotifications(
            firstSocket,
            { _id: "me", name: "Eu" },
            "room-active",
        );
        await act(async () => {
            await emit(
                firstSocket,
                "conversation:message",
                conversationMessage({ messageId: "same" }),
            );
            await emit(
                firstSocket,
                "conversation:message",
                conversationMessage({ messageId: "same" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        first.unmount();

        showToastMock.mockClear();
        const secondSocket = createFakeSocket();
        const second = renderNotifications(
            secondSocket,
            { _id: "me", name: "Eu" },
            "room-active",
        );
        await act(async () => {
            await emit(
                secondSocket,
                "message",
                legacyMessage({ _id: "same" }),
            );
            await emit(
                secondSocket,
                "conversation:message",
                conversationMessage({ messageId: "same" }),
            );
            await emit(
                secondSocket,
                "message",
                legacyMessage({ _id: "same" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        second.unmount();
    });

    it("não deduplica ids diferentes e mantém a memória de deduplicação limitada", async () => {
        setSoundEnabled(false);
        setTitleBadgeEnabled(false);
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-active");

        await act(async () => {
            for (let index = 0; index < 200; index += 1) {
                await emit(
                    socket,
                    "conversation:message",
                    conversationMessage({ messageId: `m-${index}` }),
                );
            }
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m-0" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(200);

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m-200" }),
            );
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "m-0" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(202);
    });

    it("não duplica listeners nem notificações em React StrictMode", async () => {
        const socket = createFakeSocket();
        renderHook(
            () =>
                useNotifications(
                    socket as unknown as Socket,
                    { _id: "me", name: "Eu" },
                    "room-active",
                    () => false,
                ),
            {
                wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
            },
        );

        expect(socket.handlers["conversation:message"]).toHaveLength(1);
        expect(socket.handlers["mention:new"]).toHaveLength(1);

        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
    });

    it("limpa estado ao trocar de conta e ignora callbacks assíncronos antigos", async () => {
        setHidden(true);
        let resolveReady!: (value: unknown) => void;
        const ready = new Promise((resolve) => {
            resolveReady = resolve;
        });
        setServiceWorker({ ready });
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "user-a", name: "Ana" },
            "room-active",
        );

        let pending!: Promise<unknown[]>;
        await act(async () => {
            pending = emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "from-a" }),
            );
            await Promise.resolve();
        });
        expect(socket.handlers["conversation:message"]).toHaveLength(1);

        rerender({
            active: "room-active",
            currentUser: { _id: "user-b", name: "Bia" },
            muted: false,
        });
        expect(document.title).toBe("ConvoTalk");
        expect(socket.handlers["conversation:message"]).toHaveLength(1);

        await act(async () => {
            resolveReady({
                pushManager: { getSubscription: vi.fn(async () => null) },
            });
            await pending;
        });
        expect(notificationMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({
                    messageId: "from-b-self",
                    sender: { _id: "user-b", name: "Bia", avatar: "" },
                }),
            );
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "to-b" }),
            );
        });
        expect(document.title).toBe("(1) ConvoTalk");
    });

    it("remove listeners e limpa o título no logout", async () => {
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "me", name: "Eu" },
            "room-active",
        );
        await act(async () => {
            await emit(socket, "conversation:message", conversationMessage());
        });
        expect(document.title).toBe("(1) ConvoTalk");

        rerender({
            active: "room-active",
            currentUser: null,
            muted: false,
        });
        expect(socket.handlers["conversation:message"]).toHaveLength(0);
        expect(socket.handlers["mention:new"]).toHaveLength(0);
        expect(document.title).toBe("ConvoTalk");
    });

    it("ignora message legado isoladamente e nao duplica notificacao com conversation:message", async () => {
        const legacyOnlySocket = createFakeSocket();
        const legacyOnly = renderNotifications(legacyOnlySocket);
        await act(async () => {
            await emit(
                legacyOnlySocket,
                "message",
                legacyMessage({ _id: "legacy-only" }),
            );
        });
        expect(legacyOnlySocket.on).not.toHaveBeenCalledWith(
            "message",
            expect.any(Function),
        );
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");
        legacyOnly.unmount();

        const conversationFirstSocket = createFakeSocket();
        const conversationFirst = renderNotifications(
            conversationFirstSocket,
        );
        await act(async () => {
            await emit(
                conversationFirstSocket,
                "conversation:message",
                conversationMessage({ messageId: "same-order" }),
            );
            await emit(
                conversationFirstSocket,
                "message",
                legacyMessage({ _id: "same-order" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        conversationFirst.unmount();

        showToastMock.mockClear();
        playSoundMock.mockClear();
        const legacyFirstSocket = createFakeSocket();
        const legacyFirst = renderNotifications(legacyFirstSocket);
        await act(async () => {
            await emit(
                legacyFirstSocket,
                "message",
                legacyMessage({ _id: "same-order-2" }),
            );
            await emit(
                legacyFirstSocket,
                "conversation:message",
                conversationMessage({ messageId: "same-order-2" }),
            );
            await emit(
                legacyFirstSocket,
                "message",
                legacyMessage({ _id: "same-order-2" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        legacyFirst.unmount();
    });

    it("deduplica pelo messageId canonico entre salas e eventos", async () => {
        setSoundEnabled(false);
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-active");

        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ roomId: "room-1", messageId: "global-id" }),
            );
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ roomId: "room-2", messageId: "global-id" }),
            );
            await emit(
                socket,
                "mention:new",
                mention({ roomId: "room-3", messageId: "global-id" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
    });

    it("limpa a memoria de messageId ao trocar de usuario", async () => {
        setSoundEnabled(false);
        const socket = createFakeSocket();
        const { rerender } = renderNotifications(
            socket,
            { _id: "user-a", name: "Ana" },
            "room-active",
        );
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "shared-id" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);

        rerender({
            active: "room-active",
            currentUser: { _id: "user-b", name: "Bia" },
            muted: false,
        });
        await act(async () => {
            await emit(
                socket,
                "conversation:message",
                conversationMessage({ messageId: "shared-id" }),
            );
        });
        expect(showToastMock).toHaveBeenCalledTimes(2);
    });
});
