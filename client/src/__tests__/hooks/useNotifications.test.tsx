import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Socket } from "socket.io-client";
import { useNotifications } from "../../hooks/useNotifications";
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

function message(overrides: Record<string, unknown> = {}) {
    return {
        _id: "m1",
        room: "room-1",
        type: "text",
        content: "Olá",
        sender: { _id: "other", name: "Outro", avatar: "", status: "" },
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

function renderNotifications(
    socket: ReturnType<typeof createFakeSocket> | null,
    user: { _id: string; name: string } | null = { _id: "me", name: "Eu" },
    activeRoomId: string | null = "room-active",
) {
    return renderHook(
        ({ active }: { active: string | null }) =>
            useNotifications(
                socket as unknown as Socket | null,
                user,
                active,
            ),
        { initialProps: { active: activeRoomId } },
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

    it("mostra toast, toca som e atualiza badge para mensagem em sala inativa", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket);

        expect(socket.on).toHaveBeenCalledWith("message", expect.any(Function));
        expect(socket.on).toHaveBeenCalledWith(
            "mention:new",
            expect.any(Function),
        );

        await act(async () => {
            await socket.handlers.message[0](
                message({ sender: { _id: "me", name: "Eu" } }),
            );
            await socket.handlers.message[0](message({ type: "system" }));
            await socket.handlers.message[0](
                message({ room: "room-active" }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();
        expect(playSoundMock).not.toHaveBeenCalled();

        const longText = "a".repeat(110);
        await act(async () => {
            await socket.handlers.message[0](
                message({ content: longText }),
            );
        });
        expect(showToastMock).toHaveBeenCalledWith({
            title: "Outro",
            message: `${"a".repeat(100)}...`,
        });
        expect(playSoundMock).toHaveBeenCalledTimes(1);
        expect(document.title).toBe("(1) ConvoTalk");

        await act(async () => {
            await socket.handlers.message[0](message({ content: "curta" }));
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

    it("respeita preferências de som e badge desativadas", async () => {
        setSoundEnabled(false);
        setTitleBadgeEnabled(false);
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await socket.handlers.message[0](message());
        });
        expect(showToastMock).toHaveBeenCalledTimes(1);
        expect(playSoundMock).not.toHaveBeenCalled();
        expect(document.title).toBe("ConvoTalk");
    });

    it("limpa badge e listeners ao trocar de sala ou desmontar", async () => {
        const socket = createFakeSocket();
        const { rerender, unmount } = renderNotifications(socket);
        await act(async () => {
            await socket.handlers.message[0](message());
        });
        expect(document.title).toBe("(1) ConvoTalk");

        rerender({ active: "room-2" });
        expect(document.title).toBe("ConvoTalk");

        await act(async () => {
            await socket.handlers.message[0](message({ room: "room-3" }));
        });
        expect(document.title).toBe("(1) ConvoTalk");

        unmount();
        expect(socket.off).toHaveBeenCalledWith(
            "message",
            expect.any(Function),
        );
        expect(socket.off).toHaveBeenCalledWith(
            "mention:new",
            expect.any(Function),
        );
        expect(document.title).toBe("ConvoTalk");
    });

    it("usa notificação nativa quando a aba está oculta e não há push ativa", async () => {
        setHidden(true);
        const socket = createFakeSocket();
        renderNotifications(socket);

        await act(async () => {
            await socket.handlers.message[0](
                message({ content: "x".repeat(120) }),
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
            await socket.handlers.message[0](message());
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
            await socket.handlers.message[0](message());
        });
        expect(notificationMock).toHaveBeenCalledTimes(1);
    });

    it("respeita permissão negada e preferência de notificação do navegador", async () => {
        setHidden(true);
        setNotification("denied");
        const socket = createFakeSocket();
        renderNotifications(socket);
        await act(async () => {
            await socket.handlers.message[0](message());
        });
        expect(notificationMock).not.toHaveBeenCalled();

        setBrowserNotificationsEnabled(false);
        setNotification("granted");
        await act(async () => {
            await socket.handlers.message[0](message());
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });

    it("trata menções visíveis e ocultas sem notificar sala ativa", async () => {
        const socket = createFakeSocket();
        renderNotifications(socket, { _id: "me", name: "Eu" }, "room-1");

        await act(async () => {
            await socket.handlers["mention:new"][0](
                mention({ roomId: "room-1" }),
            );
        });
        expect(showToastMock).not.toHaveBeenCalled();

        await act(async () => {
            await socket.handlers["mention:new"][0](
                mention({ roomId: "room-2", content: "m".repeat(130) }),
            );
        });
        expect(showToastMock).toHaveBeenCalledWith({
            title: expect.stringContaining("Outro"),
            message: `${"m".repeat(100)}...`,
        });
        expect(playSoundMock).toHaveBeenCalledTimes(1);

        setHidden(true);
        await act(async () => {
            await socket.handlers["mention:new"][0](
                mention({ roomId: "room-2" }),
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
            await socket.handlers["mention:new"][0](mention());
        });
        expect(notificationMock).not.toHaveBeenCalled();
    });
});
