import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { io as createSocket } from "socket.io-client";
import crypto from "node:crypto";

let clientSequence = 0;
const clientBucket = Math.floor(Math.random() * 200) + 1;

function nextClientIp() {
    clientSequence += 1;
    return `10.${clientBucket}.${Math.floor(clientSequence / 250)}.${(clientSequence % 250) + 1}`;
}

const API_ORIGIN = process.env.E2E_API_ORIGIN || "http://127.0.0.1:3100";
const API_BASE = `${API_ORIGIN}/api`;
export const E2E_PASSWORD = "senha123";

export interface E2EApiUser {
    _id: string;
    name: string;
    email: string;
}

export interface E2EAuthSession {
    token: string;
    user: E2EApiUser;
}

export async function submitLogin(
    page: Page,
    email: string,
    password: string,
) {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": nextClientIp() });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
}

export async function login(page: Page, email: string, password: string) {
    await submitLogin(page, email, password);
    await expect(page).toHaveURL(/\/chat/, { timeout: 10_000 });
}

export function roomButton(page: Page) {
    return page
        .getByRole("listitem")
        .locator('button:not([aria-haspopup="menu"])')
        .filter({ hasText: /Sala E2E/i });
}

export async function apiLogin(
    email: string,
    password = E2E_PASSWORD,
): Promise<E2EAuthSession> {
    const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-forwarded-for": nextClientIp(),
        },
        body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
        throw new Error(`API login failed for ${email}: ${response.status}`);
    }
    const data = (await response.json()) as E2EAuthSession;
    return { token: data.token, user: data.user };
}

export async function apiRequest<T>(
    token: string,
    method: string,
    path: string,
    body?: unknown,
): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
        method,
        headers: {
            authorization: `Bearer ${token}`,
            ...(body === undefined
                ? {}
                : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const data = text ? (JSON.parse(text) as unknown) : null;
    if (!response.ok) {
        throw new Error(
            `API ${method} ${path} failed: ${response.status} ${text}`,
        );
    }
    return data as T;
}

export async function apiRooms(token: string) {
    return apiRequest<
        Array<{
            _id: string;
            name?: string;
            type: "direct" | "group";
            lastMessagePreview?: string | null;
            unreadCount?: number;
            revision?: number;
            participants?: Array<{ _id: string; name?: string }>;
            preferences?: {
                pinned: boolean;
                muted: boolean;
                archived: boolean;
                markedUnread: boolean;
            };
        }>
    >(token, "GET", "/rooms");
}

export async function apiCreateDirectRoom(token: string, userId: string) {
    return apiRequest<{ _id: string; type: "direct" }>(
        token,
        "POST",
        "/rooms/direct",
        { userId },
    );
}

export async function apiCreateGroupRoom(
    token: string,
    name: string,
    participantIds: string[],
) {
    return apiRequest<{ _id: string; type: "group" }>(
        token,
        "POST",
        "/rooms/group",
        { name, participantIds },
    );
}

export async function apiSetRoomPreferences(
    token: string,
    roomId: string,
    patch: { pinned?: boolean; muted?: boolean; archived?: boolean },
) {
    return apiRequest<{
        roomId: string;
        revision: number;
        preferences: {
            pinned: boolean;
            muted: boolean;
            archived: boolean;
            markedUnread: boolean;
        };
        unreadCount: number;
    }>(token, "PATCH", `/rooms/${roomId}/preferences`, patch);
}

export async function apiMarkRoomRead(token: string, roomId: string) {
    return apiRequest<{ roomId: string; revision: number }>(
        token,
        "POST",
        `/rooms/${roomId}/read`,
    );
}

export async function apiMarkRoomUnread(token: string, roomId: string) {
    return apiRequest<{ roomId: string; revision: number }>(
        token,
        "POST",
        `/rooms/${roomId}/unread`,
    );
}

export async function apiLeaveRoom(token: string, roomId: string) {
    return apiRequest<{ _id: string }>(token, "POST", `/rooms/${roomId}/leave`);
}

export async function apiDeleteRoom(token: string, roomId: string) {
    return apiRequest<{ message: string }>(
        token,
        "DELETE",
        `/rooms/${roomId}`,
    );
}

export async function sendMessageViaApi(
    token: string,
    input: { roomId: string; content: string; clientMessageId?: string },
) {
    const socket = createSocket(API_ORIGIN, {
        auth: { token },
        transports: ["websocket"],
        reconnection: false,
        forceNew: true,
    });
    try {
        const handlersReady = new Promise<void>((resolve) => {
            socket.once("user_online", () => resolve());
        });
        await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(
                () => reject(new Error("Socket connect timeout")),
                10_000,
            );
            socket.once("connect", () => {
                clearTimeout(timer);
                resolve();
            });
            socket.once("connect_error", (error) => {
                clearTimeout(timer);
                reject(error);
            });
        });
        let handlerTimer: ReturnType<typeof setTimeout> | undefined;
        try {
            await Promise.race([
                handlersReady,
                new Promise<never>((_, reject) => {
                    handlerTimer = setTimeout(
                        () => reject(new Error("Socket handlers timeout")),
                        10_000,
                    );
                }),
            ]);
        } finally {
            if (handlerTimer) clearTimeout(handlerTimer);
        }
        const ack = await new Promise<{ error?: string }>((resolve, reject) => {
            const timer = setTimeout(
                () => reject(new Error("Message ack timeout")),
                10_000,
            );
            socket.emit(
                "message",
                {
                    roomId: input.roomId,
                    content: input.content,
                    attachments: [],
                    clientMessageId:
                        input.clientMessageId ?? crypto.randomUUID(),
                },
                (response: { error?: string }) => {
                    clearTimeout(timer);
                    resolve(response ?? {});
                },
            );
        });
        if (ack?.error) throw new Error(ack.error);
        return ack;
    } finally {
        socket.disconnect();
    }
}

export async function openRoom(page: Page, name: string | RegExp) {
    const row = page
        .getByRole("listitem")
        .getByRole("button", { name });
    await expect(row.first()).toBeVisible({ timeout: 10_000 });
    await row.first().click();
}

export function rowFor(page: Page, name: string | RegExp) {
    return page
        .locator('aside[aria-label="Conversation list"]')
        .getByRole("listitem")
        .filter({
            has: page.getByRole("button", { name }),
        })
        .first();
}

export function menuTrigger(page: Page, name: string) {
    return page.getByRole("button", {
        name: `Conversation actions for ${name}`,
        exact: true,
    });
}

export async function openRowMenu(page: Page, name: string) {
    await menuTrigger(page, name).click();
    return page.getByRole("menu");
}

export interface NotificationControlSnapshot {
    readyRequests: number;
    readyPending: boolean;
    readyResolved: boolean;
    getSubscriptionCalls: number;
}

export async function installNotificationSpies(
    page: Page,
    options: { deferServiceWorkerReady?: boolean } = {},
) {
    const deferReady = options.deferServiceWorkerReady === true;
    await page.addInitScript((deferServiceWorkerReady: boolean) => {
        const state = {
            sounds: 0,
            notifications: [] as Array<{
                title: string;
                options?: NotificationOptions;
            }>,
        };
        (window as unknown as { __e2eSpies: typeof state }).__e2eSpies = state;

        const originalServiceWorker = Object.getOwnPropertyDescriptor(
            navigator,
            "serviceWorker",
        );
        const originalNotification = Object.getOwnPropertyDescriptor(
            window,
            "Notification",
        );
        const originalAudioContext = Object.getOwnPropertyDescriptor(
            window,
            "AudioContext",
        );
        const originalWebkitAudioContext = Object.getOwnPropertyDescriptor(
            window,
            "webkitAudioContext",
        );
        const restoreDescriptor = (
            target: object,
            key: string,
            descriptor: PropertyDescriptor | undefined,
        ) => {
            if (descriptor) {
                Object.defineProperty(target, key, descriptor);
            } else {
                Reflect.deleteProperty(target, key);
            }
        };

        class FakeAudioContext {
            state = "running";
            currentTime = 0;
            destination = {};
            createOscillator() {
                return {
                    type: "sine",
                    frequency: { value: 0 },
                    connect() {},
                    start() {
                        state.sounds += 1;
                    },
                    stop() {},
                };
            }
            createGain() {
                return {
                    gain: {
                        value: 0,
                        setValueAtTime() {},
                        exponentialRampToValueAtTime() {},
                        linearRampToValueAtTime() {},
                    },
                    connect() {},
                };
            }
            resume() {
                return Promise.resolve();
            }
        }
        (window as unknown as { AudioContext: unknown }).AudioContext =
            FakeAudioContext;
        (
            window as unknown as { webkitAudioContext: unknown }
        ).webkitAudioContext = FakeAudioContext;

        class FakeNotification {
            static permission = "granted";
            static requestPermission = () =>
                Promise.resolve("granted" as NotificationPermission);
            constructor(
                title: string,
                options?: NotificationOptions,
            ) {
                state.notifications.push({ title, options });
            }
            close() {}
        }
        (window as unknown as { Notification: unknown }).Notification =
            FakeNotification;

        type Registration = {
            pushManager: {
                getSubscription: () => Promise<null>;
            };
        };
        let settleReady: (value: Registration) => void = () => {};
        const deferredReady = new Promise<Registration>((resolve) => {
            settleReady = resolve;
        });
        const control = {
            readyRequests: 0,
            readyPending: false,
            readyResolved: false,
            getSubscriptionCalls: 0,
            resolveReady: () => {},
            restore: () => {},
        };
        const registration: Registration = {
            pushManager: {
                getSubscription: () => {
                    control.getSubscriptionCalls += 1;
                    return Promise.resolve(null);
                },
            },
        };
        control.resolveReady = () => {
            if (control.readyResolved) return;
            control.readyResolved = true;
            control.readyPending = false;
            settleReady(registration);
        };
        control.restore = () => {
            restoreDescriptor(
                navigator,
                "serviceWorker",
                originalServiceWorker,
            );
            restoreDescriptor(window, "Notification", originalNotification);
            restoreDescriptor(window, "AudioContext", originalAudioContext);
            restoreDescriptor(
                window,
                "webkitAudioContext",
                originalWebkitAudioContext,
            );
        };
        (
            window as unknown as { __e2eNotificationControl: typeof control }
        ).__e2eNotificationControl = control;

        Object.defineProperty(navigator, "serviceWorker", {
            configurable: true,
            value: {
                register: () => Promise.resolve({}),
                get ready() {
                    if (!deferServiceWorkerReady) {
                        return Promise.resolve(registration);
                    }
                    control.readyRequests += 1;
                    if (!control.readyResolved) {
                        control.readyPending = true;
                    }
                    return deferredReady;
                },
            },
        });
    }, deferReady);
}

export async function readNotificationControl(
    page: Page,
): Promise<NotificationControlSnapshot> {
    return page.evaluate(() => {
        const control = (
            window as unknown as {
                __e2eNotificationControl?: NotificationControlSnapshot;
            }
        ).__e2eNotificationControl;
        if (!control) {
            throw new Error("Notification control not installed");
        }
        return {
            readyRequests: control.readyRequests,
            readyPending: control.readyPending,
            readyResolved: control.readyResolved,
            getSubscriptionCalls: control.getSubscriptionCalls,
        };
    });
}

export async function resolveDeferredServiceWorkerReady(page: Page) {
    await page.evaluate(() => {
        const control = (
            window as unknown as {
                __e2eNotificationControl?: {
                    resolveReady: () => void;
                };
            }
        ).__e2eNotificationControl;
        if (!control) {
            throw new Error("Notification control not installed");
        }
        control.resolveReady();
    });
}

export async function restoreNotificationSpies(page: Page) {
    await page.evaluate(() => {
        const control = (
            window as unknown as {
                __e2eNotificationControl?: {
                    restore: () => void;
                };
            }
        ).__e2eNotificationControl;
        control?.restore();
        const documentRecord = document as unknown as Record<string, unknown>;
        delete documentRecord.hidden;
        delete documentRecord.visibilityState;
        document.dispatchEvent(new Event("visibilitychange"));
        Reflect.deleteProperty(window, "__e2eNotificationControl");
        Reflect.deleteProperty(window, "__e2eSpies");
    });
}

export async function setDocumentHidden(page: Page, hidden: boolean) {
    await page.evaluate((value) => {
        Object.defineProperty(document, "hidden", {
            configurable: true,
            get: () => value,
        });
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => (value ? "hidden" : "visible"),
        });
        document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
}

export async function readSpies(page: Page) {
    return page.evaluate(() => {
        const state = (
            window as unknown as {
                __e2eSpies?: {
                    sounds: number;
                    notifications: Array<{
                        title: string;
                        options?: NotificationOptions;
                    }>;
                };
            }
        ).__e2eSpies;
        return state ?? { sounds: 0, notifications: [] };
    });
}

export async function expectNoHorizontalOverflow(page: Page) {
    const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        const max = Math.max(root.scrollWidth, document.body.scrollWidth);
        return max - window.innerWidth;
    });
    expect(overflow, "horizontal overflow").toBeLessThanOrEqual(1);
}

export async function expectMinTarget(locator: ReturnType<Page["locator"]>) {
    const box = await locator.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
}

export async function newLoggedInContext(
    browser: Browser,
    email: string,
    password = E2E_PASSWORD,
): Promise<{ context: BrowserContext; page: Page }> {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, email, password);
    return { context, page };
}
