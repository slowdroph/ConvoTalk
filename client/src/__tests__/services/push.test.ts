import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    getCurrentPushSubscription,
    getVapidPublicKey,
    isPushSupported,
    subscribeToPush,
    unsubscribeFromPush,
} from "../../services/push";

vi.mock("../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn() },
}));

import api from "../../services/api";

const getMock = vi.mocked(api.get);
const postMock = vi.mocked(api.post);

function createKey(base64: string): { key: Uint8Array; buffer: ArrayBuffer } {
    const binary = window.atob(base64.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return { key: bytes, buffer: bytes.buffer.slice(0) as ArrayBuffer };
}

function makeSubscription(options: {
    applicationServerKey?: ArrayBuffer | null;
    json?: Record<string, unknown>;
    endpoint?: string;
}) {
    return {
        endpoint: options.endpoint ?? "https://push.example/sub",
        options: { applicationServerKey: options.applicationServerKey ?? null },
        toJSON: vi.fn(
            () =>
                options.json ?? {
                    endpoint: "https://push.example/sub",
                    keys: { p256dh: "p256dh-key", auth: "auth-key" },
                },
        ),
        unsubscribe: vi.fn(async () => true),
    };
}

const originalServiceWorker = Object.getOwnPropertyDescriptor(
    navigator,
    "serviceWorker",
);
const originalNotification = Object.getOwnPropertyDescriptor(
    globalThis,
    "Notification",
);
const originalPushManager = Object.getOwnPropertyDescriptor(window, "PushManager");

function setServiceWorker(value: unknown) {
    if (value === undefined) {
        Reflect.deleteProperty(navigator, "serviceWorker");
        return;
    }
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value,
    });
}

function setNotification(value: unknown) {
    if (value === undefined) {
        Reflect.deleteProperty(window, "Notification");
        return;
    }
    Object.defineProperty(window, "Notification", {
        configurable: true,
        writable: true,
        value,
    });
}

function setPushManager(value: unknown) {
    if (value === undefined) {
        Reflect.deleteProperty(window, "PushManager");
        return;
    }
    Object.defineProperty(window, "PushManager", {
        configurable: true,
        writable: true,
        value,
    });
}

function enablePushSupport(registration: unknown, permission = "granted") {
    setServiceWorker({ ready: Promise.resolve(registration) });
    setPushManager(function PushManager() {});
    const notification = Object.assign(function Notification() {}, {
        permission,
        requestPermission: vi.fn(async () => permission),
    });
    setNotification(notification);
    return notification;
}

beforeEach(() => {
    vi.clearAllMocks();
    setServiceWorker(undefined);
    setPushManager(undefined);
    setNotification(undefined);
});

afterEach(() => {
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
    if (originalPushManager) {
        Object.defineProperty(window, "PushManager", originalPushManager);
    } else {
        Reflect.deleteProperty(window, "PushManager");
    }
});

describe("serviço de push", () => {
    it("detecta suporte e busca chave pública com fallbacks", async () => {
        expect(isPushSupported()).toBe(false);

        enablePushSupport({});
        expect(isPushSupported()).toBe(true);

        getMock.mockResolvedValueOnce({ data: { publicKey: "BKey" } });
        await expect(getVapidPublicKey()).resolves.toBe("BKey");
        getMock.mockResolvedValueOnce({ data: {} });
        await expect(getVapidPublicKey()).resolves.toBeNull();
        getMock.mockRejectedValueOnce(new Error("offline"));
        await expect(getVapidPublicKey()).resolves.toBeNull();
    });

    it("retorna null ao consultar inscrição sem suporte ou com erro", async () => {
        await expect(getCurrentPushSubscription()).resolves.toBeNull();

        const subscription = makeSubscription({});
        const registration = {
            pushManager: { getSubscription: vi.fn(async () => subscription) },
        };
        enablePushSupport(registration);
        await expect(getCurrentPushSubscription()).resolves.toBe(subscription);

        registration.pushManager.getSubscription.mockRejectedValueOnce(
            new Error("sw"),
        );
        await expect(getCurrentPushSubscription()).resolves.toBeNull();
    });

    it("assinatura e desassinatura retornam cedo sem suporte", async () => {
        await expect(subscribeToPush()).resolves.toBe(false);
        await expect(unsubscribeFromPush()).resolves.toBe(true);
    });

    it("assina quando não há inscrição existente", async () => {
        const subscription = makeSubscription({});
        const registration = {
            pushManager: {
                getSubscription: vi.fn(async () => null),
                subscribe: vi.fn(async () => subscription),
            },
        };
        const notification = enablePushSupport(registration);
        getMock.mockResolvedValue({ data: { publicKey: "AQIDBA" } });
        postMock.mockResolvedValue({ data: {} });

        await expect(subscribeToPush()).resolves.toBe(true);
        expect(notification.requestPermission).toHaveBeenCalledTimes(1);
        expect(registration.pushManager.subscribe).toHaveBeenCalledWith({
            userVisibleOnly: true,
            applicationServerKey: expect.any(Uint8Array),
        });
        expect(postMock).toHaveBeenCalledWith("/push/subscribe", {
            endpoint: "https://push.example/sub",
            keys: { p256dh: "p256dh-key", auth: "auth-key" },
            userAgent: navigator.userAgent,
        });
    });

    it("recusa quando permissão, chave ou dados da inscrição estão ausentes", async () => {
        const registration = {
            pushManager: {
                getSubscription: vi.fn(async () => null),
                subscribe: vi.fn(),
            },
        };
        enablePushSupport(registration, "denied");
        await expect(subscribeToPush()).resolves.toBe(false);
        expect(getMock).not.toHaveBeenCalled();

        enablePushSupport(registration, "granted");
        getMock.mockResolvedValueOnce({ data: {} });
        await expect(subscribeToPush()).resolves.toBe(false);

        getMock.mockResolvedValueOnce({ data: { publicKey: "AQIDBA" } });
        registration.pushManager.subscribe.mockResolvedValueOnce(
            makeSubscription({
                json: { endpoint: "https://push.example/sub", keys: {} },
            }),
        );
        await expect(subscribeToPush()).resolves.toBe(false);
    });

    it("reutiliza inscrição quando a chave VAPID confere", async () => {
        const key = createKey("AQIDBA");
        const subscription = makeSubscription({
            applicationServerKey: key.buffer,
        });
        const registration = {
            pushManager: {
                getSubscription: vi.fn(async () => subscription),
                subscribe: vi.fn(),
            },
        };
        enablePushSupport(registration);
        getMock.mockResolvedValue({ data: { publicKey: "AQIDBA" } });
        postMock.mockResolvedValue({ data: {} });

        await expect(subscribeToPush()).resolves.toBe(true);
        expect(subscription.unsubscribe).not.toHaveBeenCalled();
        expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
        expect(postMock).toHaveBeenCalledTimes(1);
    });

    it("renova inscrição quando a chave VAPID muda de tamanho ou conteúdo", async () => {
        const key = createKey("AQIDBA");
        const oldSubscription = makeSubscription({
            applicationServerKey: createKey("AQID").buffer,
        });
        const newSubscription = makeSubscription({
            applicationServerKey: key.buffer,
        });
        const registration = {
            pushManager: {
                getSubscription: vi.fn(async () => oldSubscription),
                subscribe: vi.fn(async () => newSubscription),
            },
        };
        enablePushSupport(registration);
        getMock.mockResolvedValue({ data: { publicKey: "AQIDBA" } });
        postMock.mockResolvedValue({ data: {} });

        await expect(subscribeToPush()).resolves.toBe(true);
        expect(oldSubscription.unsubscribe).toHaveBeenCalledTimes(1);
        expect(registration.pushManager.subscribe).toHaveBeenCalledTimes(1);

        const sameLengthDifferentKey = makeSubscription({
            applicationServerKey: createKey("AQIDBQ").buffer,
        });
        registration.pushManager.getSubscription.mockResolvedValueOnce(
            sameLengthDifferentKey,
        );
        registration.pushManager.subscribe.mockResolvedValueOnce(
            newSubscription,
        );
        await expect(subscribeToPush()).resolves.toBe(true);
        expect(sameLengthDifferentKey.unsubscribe).toHaveBeenCalledTimes(1);
    });

    it("trata falhas de inscrição e de requisição", async () => {
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        const subscription = makeSubscription({});
        const registration = {
            pushManager: {
                getSubscription: vi.fn(async () => null),
                subscribe: vi.fn(async () => subscription),
            },
        };
        enablePushSupport(registration);
        getMock.mockResolvedValue({ data: { publicKey: "AQIDBA" } });
        postMock.mockRejectedValueOnce(new Error("rede"));

        await expect(subscribeToPush()).resolves.toBe(false);
        expect(consoleError).toHaveBeenCalled();

        registration.pushManager.getSubscription.mockRejectedValueOnce(
            new Error("sw"),
        );
        await expect(subscribeToPush()).resolves.toBe(false);
        consoleError.mockRestore();
    });

    it("desassina enviando endpoint ao servidor antes de remover localmente", async () => {
        const subscription = makeSubscription({});
        const registration = {
            pushManager: { getSubscription: vi.fn(async () => subscription) },
        };
        enablePushSupport(registration);
        postMock.mockResolvedValue({ data: {} });

        await expect(unsubscribeFromPush()).resolves.toBe(true);
        expect(postMock).toHaveBeenCalledWith("/push/unsubscribe", {
            endpoint: "https://push.example/sub",
        });
        expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);

        const noSubscription = {
            pushManager: { getSubscription: vi.fn(async () => null) },
        };
        enablePushSupport(noSubscription);
        postMock.mockClear();
        await expect(unsubscribeFromPush()).resolves.toBe(true);
        expect(postMock).not.toHaveBeenCalled();
    });

    it("trata falhas ao desassinar sem desinscrever localmente", async () => {
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        const subscription = makeSubscription({});
        const registration = {
            pushManager: { getSubscription: vi.fn(async () => subscription) },
        };
        enablePushSupport(registration);
        postMock.mockRejectedValueOnce(new Error("servidor"));

        await expect(unsubscribeFromPush()).resolves.toBe(false);
        expect(subscription.unsubscribe).not.toHaveBeenCalled();

        registration.pushManager.getSubscription.mockRejectedValueOnce(
            new Error("sw"),
        );
        await expect(unsubscribeFromPush()).resolves.toBe(false);
        expect(consoleError).toHaveBeenCalled();
        consoleError.mockRestore();
    });
});
