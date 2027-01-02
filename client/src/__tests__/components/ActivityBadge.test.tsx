import type { ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { ActivityProvider } from "../../providers/ActivityProvider";
import { useActivity } from "../../hooks/useActivity";
import {
    AuthContext,
    type AuthContextType,
} from "../../contexts/AuthContext";
import {
    SocketContext,
    type SocketContextType,
} from "../../contexts/SocketContext";
import ActivityUtilityLink from "../../features/activity/components/ActivityUtilityLink";
import type {
    ActivityItemPayload,
    ActivityUnreadCountPayload,
    User,
} from "../../types";

const service = vi.hoisted(() => ({
    getActivity: vi.fn(),
    getActivityUnreadCount: vi.fn(),
    markActivityRead: vi.fn(),
    markAllActivityRead: vi.fn(),
}));

vi.mock("../../services/activity", () => service);

type Handler = (payload?: unknown) => void;

interface FakeSocket {
    on: ReturnType<typeof vi.fn>;
    off: ReturnType<typeof vi.fn>;
    emit: (event: string, payload?: unknown) => void;
}

function createFakeSocket(): FakeSocket {
    const handlers = new Map<string, Set<Handler>>();
    return {
        on: vi.fn((event: string, handler: Handler) => {
            const set = handlers.get(event) ?? new Set<Handler>();
            set.add(handler);
            handlers.set(event, set);
        }),
        off: vi.fn((event: string, handler: Handler) => {
            handlers.get(event)?.delete(handler);
        }),
        emit: (event: string, payload?: unknown) => {
            for (const handler of [...(handlers.get(event) ?? [])]) {
                handler(payload);
            }
        },
    };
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

const USER = { _id: "user-a", name: "Ana" } as User;

function makeItem(id: string): ActivityItemPayload {
    return {
        id,
        type: "mention",
        createdAt: "2026-01-02T00:00:00.000Z",
        readAt: null,
        actor: null,
        room: null,
        target: { kind: "room", roomId: "room-1" },
    };
}

function StatusProbe() {
    const { countStatus } = useActivity();
    return <span data-testid="count-status">{countStatus}</span>;
}

function renderBadge(socket: FakeSocket): ReactNode {
    const authValue = {
        user: USER,
        token: "token",
        login: vi.fn(),
        register: vi.fn(),
        updateUser: vi.fn(),
        refreshUser: vi.fn(async () => {}),
        setMessageQuota: vi.fn(),
        logout: vi.fn(async () => {}),
        loading: false,
    } as AuthContextType;
    const socketValue: SocketContextType = {
        socket: socket as unknown as Socket,
        onlineUsers: [],
        connected: true,
        reconnecting: false,
        reconnectAttempt: 0,
        hasConnectedOnce: true,
    };
    return (
        <AuthContext.Provider value={authValue}>
            <SocketContext.Provider value={socketValue}>
                <ActivityProvider>
                    <MemoryRouter initialEntries={["/chat"]}>
                        <ActivityUtilityLink variant="rail" />
                    </MemoryRouter>
                    <StatusProbe />
                </ActivityProvider>
            </SocketContext.Provider>
        </AuthContext.Provider>
    );
}

beforeEach(async () => {
    vi.clearAllMocks();
    service.getActivity.mockReset();
    service.getActivityUnreadCount.mockReset();
    service.markActivityRead.mockReset();
    service.markAllActivityRead.mockReset();
    await i18n.changeLanguage("en");
});

afterEach(() => {
    cleanup();
});

describe("ActivityBadge reconciling presentation", () => {
    it("shows a complete preserved count as stale while reconciling and restores it after an eligible GET", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({ unreadCount: 3, unreadCountComplete: true })
            .mockImplementationOnce(() => reconcile.promise)
            .mockResolvedValueOnce({ unreadCount: 7, unreadCountComplete: true });
        const socket = createFakeSocket();
        render(renderBadge(socket));

        await waitFor(() =>
            expect(
                screen.getByRole("link", {
                    name: "Activity, 3 unread activity items",
                }),
            ).toBeInTheDocument(),
        );
        const confirmedLink = screen.getByRole("link", {
            name: "Activity, 3 unread activity items",
        });
        const confirmedBadge = confirmedLink.querySelector(
            "[data-activity-badge]",
        );
        expect(confirmedBadge).toHaveTextContent("3");
        expect(confirmedBadge).toHaveAttribute("data-activity-badge", "exact");
        expect(confirmedBadge).not.toHaveAttribute("data-stale");

        await act(async () => {
            socket.emit("activity:new", makeItem("item-1"));
            await Promise.resolve();
        });

        await waitFor(() =>
            expect(
                screen.getByTestId("count-status"),
            ).toHaveTextContent("reconciling"),
        );
        const reconcilingLink = screen.getByRole("link", {
            name: "Activity, 3 unread activity items (stale count)",
        });
        const reconcilingBadge = reconcilingLink.querySelector(
            "[data-activity-badge]",
        );
        expect(reconcilingBadge).toHaveTextContent("3");
        expect(reconcilingBadge).toHaveAttribute("data-activity-badge", "exact");
        expect(reconcilingBadge).toHaveAttribute("data-stale", "true");
        expect(reconcilingBadge).toHaveClass(
            "ring-1",
            "ring-warning-border",
        );

        await act(async () => {
            reconcile.resolve({ unreadCount: 7, unreadCountComplete: true });
            await Promise.resolve();
            await Promise.resolve();
        });

        await waitFor(() =>
            expect(
                screen.getByRole("link", {
                    name: "Activity, 7 unread activity items",
                }),
            ).toBeInTheDocument(),
        );
        expect(screen.getByTestId("count-status")).toHaveTextContent(
            "confirmed",
        );
        const restoredBadge = screen
            .getByRole("link", {
                name: "Activity, 7 unread activity items",
            })
            .querySelector("[data-activity-badge]");
        expect(restoredBadge).toHaveTextContent("7");
        expect(restoredBadge).not.toHaveAttribute("data-stale");
        expect(restoredBadge).not.toHaveClass("ring-1");
    });

    it("shows an incomplete positive count as stale while reconciling and keeps the stale indication after reconciliation failure", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 500,
                unreadCountComplete: false,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        render(renderBadge(socket));

        await waitFor(() =>
            expect(
                screen.getByRole("link", {
                    name: "Activity, At least 500 unread activity items",
                }),
            ).toBeInTheDocument(),
        );
        const confirmedBadge = screen
            .getByRole("link", {
                name: "Activity, At least 500 unread activity items",
            })
            .querySelector("[data-activity-badge]");
        expect(confirmedBadge).toHaveTextContent("500+");
        expect(confirmedBadge).not.toHaveAttribute("data-stale");

        await act(async () => {
            socket.emit("activity:new", makeItem("item-2"));
            await Promise.resolve();
        });

        await waitFor(() =>
            expect(
                screen.getByTestId("count-status"),
            ).toHaveTextContent("reconciling"),
        );
        const reconcilingLink = screen.getByRole("link", {
            name: "Activity, At least 500 unread activity items (stale count)",
        });
        const reconcilingBadge = reconcilingLink.querySelector(
            "[data-activity-badge]",
        );
        expect(reconcilingBadge).toHaveTextContent("500+");
        expect(reconcilingBadge).toHaveAttribute(
            "data-activity-badge",
            "lower-bound",
        );
        expect(reconcilingBadge).toHaveAttribute("data-stale", "true");

        await act(async () => {
            reconcile.reject(new Error("offline"));
            await Promise.resolve();
            await Promise.resolve();
        });

        await waitFor(() =>
            expect(screen.getByTestId("count-status")).toHaveTextContent(
                "stale",
            ),
        );
        const staleLink = screen.getByRole("link", {
            name: "Activity, At least 500 unread activity items (stale count)",
        });
        const staleBadge = staleLink.querySelector("[data-activity-badge]");
        expect(staleBadge).toHaveTextContent("500+");
        expect(staleBadge).toHaveAttribute("data-stale", "true");
    });

    it("does not fabricate a badge or dot for a null count while reconciling", async () => {
        const initial = deferred<ActivityUnreadCountPayload>();
        const followUp = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockImplementationOnce(() => initial.promise)
            .mockImplementationOnce(() => followUp.promise);
        const socket = createFakeSocket();
        render(renderBadge(socket));

        await waitFor(() =>
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1),
        );

        await act(async () => {
            socket.emit("activity:new", makeItem("item-3"));
            await Promise.resolve();
        });

        await waitFor(() =>
            expect(screen.getByTestId("count-status")).toHaveTextContent(
                "reconciling",
            ),
        );
        const link = screen.getByRole("link", { name: "Activity" });
        expect(link.querySelector("[data-activity-badge]")).toBeNull();
        expect(link.querySelector("[data-dot]")).toBeNull();

        await act(async () => {
            initial.resolve({ unreadCount: 9, unreadCountComplete: true });
            await Promise.resolve();
            await Promise.resolve();
        });
        await waitFor(() =>
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2),
        );
        expect(screen.getByRole("link", { name: "Activity" })).toBeInTheDocument();
        expect(screen.getByTestId("count-status")).toHaveTextContent(
            "reconciling",
        );

        await act(async () => {
            followUp.resolve({ unreadCount: 1, unreadCountComplete: true });
            await Promise.resolve();
            await Promise.resolve();
        });

        await waitFor(() =>
            expect(
                screen.getByRole("link", {
                    name: "Activity, 1 unread activity item",
                }),
            ).toBeInTheDocument(),
        );
        const confirmedBadge = screen
            .getByRole("link", {
                name: "Activity, 1 unread activity item",
            })
            .querySelector("[data-activity-badge]");
        expect(confirmedBadge).toHaveTextContent("1");
        expect(confirmedBadge).not.toHaveAttribute("data-stale");
    });
});
