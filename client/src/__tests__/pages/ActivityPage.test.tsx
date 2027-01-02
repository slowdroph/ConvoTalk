import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import {
    MemoryRouter,
    Route,
    Routes,
    useLocation,
    useNavigationType,
} from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import ActivityPage from "../../pages/ActivityPage";
import {
    ActivityContext,
    type ActivityContextType,
} from "../../contexts/ActivityContext";
import {
    SocketContext,
    type SocketContextType,
} from "../../contexts/SocketContext";
import { getActivity } from "../../services/activity";
import type {
    ActivityProviderEvent,
    ActivityProviderListener,
} from "../../features/activity/types";
import type {
    ActivityItemPayload,
    ActivityPagePayload,
    ActivityReadPayload,
} from "../../types";

const serviceMock = vi.hoisted(() => ({
    getActivity: vi.fn(),
    getActivityUnreadCount: vi.fn(),
    markActivityRead: vi.fn(),
    markAllActivityRead: vi.fn(),
}));

vi.mock("../../services/activity", () => serviceMock);

const toastMock = vi.hoisted(() => ({
    showToast: vi.fn(),
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: toastMock.showToast }),
}));

const getActivityMock = vi.mocked(getActivity);

type ActivityCountStatus = ActivityContextType["countStatus"];

interface Deferred<T> {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function makeItem(
    id: string,
    overrides: Partial<ActivityItemPayload> = {},
): ActivityItemPayload {
    return {
        id,
        type: "mention",
        createdAt: "2026-01-02T10:00:00.000Z",
        readAt: null,
        actor: {
            _id: "u1",
            name: "Ana",
            publicId: "ANA",
            avatar: "",
        },
        room: {
            id: "r1",
            type: "group",
            name: "Equipe",
            avatar: "",
        },
        preview: `preview-${id}`,
        target: { kind: "message", roomId: "r1", messageId: "m1" },
        ...overrides,
    };
}

function makePage(
    overrides: Partial<ActivityPagePayload> = {},
): ActivityPagePayload {
    return {
        items: [],
        nextCursor: null,
        unreadCount: 2,
        unreadCountComplete: true,
        ...overrides,
    };
}

let listeners = new Set<ActivityProviderListener>();
let activityFns: {
    subscribe: ReturnType<typeof vi.fn>;
    refreshCount: ReturnType<typeof vi.fn>;
    markActivityRead: ReturnType<typeof vi.fn>;
    markAllActivityRead: ReturnType<typeof vi.fn>;
    captureListCountToken: ReturnType<typeof vi.fn>;
    applyListCountSnapshot: ReturnType<typeof vi.fn>;
};
let activityCountState: {
    unreadCount: number | null;
    unreadCountComplete: boolean;
    countStatus: ActivityCountStatus;
};
let socketState: {
    connected: boolean;
    socket: { on: ReturnType<typeof vi.fn>; off: ReturnType<typeof vi.fn> };
};

function createActivityFns() {
    return {
        subscribe: vi.fn((listener: ActivityProviderListener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        }),
        refreshCount: vi.fn(),
        markActivityRead: vi.fn(),
        markAllActivityRead: vi.fn(),
        captureListCountToken: vi.fn().mockReturnValue(1),
        applyListCountSnapshot: vi.fn().mockReturnValue(true),
    };
}

function buildTree(initialEntry: string) {
    const activityValue: ActivityContextType = {
        unreadCount: activityCountState.unreadCount,
        unreadCountComplete: activityCountState.unreadCountComplete,
        countStatus: activityCountState.countStatus,
        subscribe: activityFns.subscribe as ActivityContextType["subscribe"],
        refreshCount:
            activityFns.refreshCount as ActivityContextType["refreshCount"],
        markActivityRead:
            activityFns.markActivityRead as ActivityContextType["markActivityRead"],
        markAllActivityRead:
            activityFns.markAllActivityRead as ActivityContextType["markAllActivityRead"],
        captureListCountToken:
            activityFns.captureListCountToken as ActivityContextType["captureListCountToken"],
        applyListCountSnapshot:
            activityFns.applyListCountSnapshot as ActivityContextType["applyListCountSnapshot"],
    };
    const socketValue: SocketContextType = {
        socket: socketState.socket as unknown as SocketContextType["socket"],
        onlineUsers: [],
        connected: socketState.connected,
        reconnecting: false,
        reconnectAttempt: 0,
        hasConnectedOnce: socketState.connected,
    };

    return (
        <ActivityContext.Provider value={activityValue}>
            <SocketContext.Provider value={socketValue}>
                <MemoryRouter initialEntries={[initialEntry]}>
                    <Routes>
                        <Route path="/activity" element={<ActivityPage />} />
                        <Route
                            path="/chat/:roomId"
                            element={<div data-testid="chat-route" />}
                        />
                        <Route
                            path="/chat"
                            element={<div data-testid="chat-list-route" />}
                        />
                        <Route
                            path="/friends"
                            element={<div data-testid="friends-route" />}
                        />
                        <Route
                            path="*"
                            element={<div data-testid="other-route" />}
                        />
                    </Routes>
                    <LocationProbe />
                </MemoryRouter>
            </SocketContext.Provider>
        </ActivityContext.Provider>
    );
}

function LocationProbe() {
    const location = useLocation();
    const navigationType = useNavigationType();
    return (
        <span data-testid="location">
            {location.pathname}
            {location.search}|{navigationType}
        </span>
    );
}

function renderActivity(
    options: {
        initialEntry?: string;
        connected?: boolean;
        unreadCount?: number | null;
        unreadCountComplete?: boolean;
        countStatus?: ActivityCountStatus;
    } = {},
) {
    if (options.connected !== undefined) {
        socketState.connected = options.connected;
    }
    if (options.unreadCount !== undefined) {
        activityCountState.unreadCount = options.unreadCount;
    }
    if (options.unreadCountComplete !== undefined) {
        activityCountState.unreadCountComplete = options.unreadCountComplete;
    }
    if (options.countStatus !== undefined) {
        activityCountState.countStatus = options.countStatus;
    }
    const initialEntry = options.initialEntry ?? "/activity";
    const view = render(buildTree(initialEntry));
    return {
        ...view,
        rerenderActivity(
            next: {
                connected?: boolean;
                unreadCount?: number | null;
                unreadCountComplete?: boolean;
                countStatus?: ActivityCountStatus;
            } = {},
        ) {
            if (next.connected !== undefined) {
                socketState.connected = next.connected;
            }
            if (next.unreadCount !== undefined) {
                activityCountState.unreadCount = next.unreadCount;
            }
            if (next.unreadCountComplete !== undefined) {
                activityCountState.unreadCountComplete =
                    next.unreadCountComplete;
            }
            if (next.countStatus !== undefined) {
                activityCountState.countStatus = next.countStatus;
            }
            view.rerender(buildTree(initialEntry));
        },
    };
}

async function resolveDeferred<T>(pending: Deferred<T>, value: T) {
    await act(async () => {
        pending.resolve(value);
        await Promise.resolve();
        await Promise.resolve();
    });
}

function emit(event: ActivityProviderEvent) {
    act(() => {
        for (const listener of [...listeners]) {
            listener(event);
        }
    });
}

function getList(): HTMLElement {
    return screen.getByRole("list", { name: "Activity list" });
}

function getIds(): string[] {
    return Array.from(
        getList().querySelectorAll("[data-activity-id]"),
    ).map((node) => node.getAttribute("data-activity-id") ?? "");
}

function getReadStates(): Record<string, string> {
    return Object.fromEntries(
        Array.from(getList().querySelectorAll("[data-activity-id]")).map(
            (node) => [
                node.getAttribute("data-activity-id") ?? "",
                node.getAttribute("data-read") ?? "",
            ],
        ),
    );
}

async function waitForIds(ids: string[]) {
    await waitFor(() => {
        expect(getIds()).toEqual(ids);
    });
}

beforeEach(async () => {
    vi.resetAllMocks();
    cleanup();
    await act(async () => {
        await i18n.changeLanguage("en");
    });
    listeners = new Set();
    activityFns = createActivityFns();
    activityFns.markActivityRead.mockResolvedValue({
        ids: [],
        unreadCount: 0,
        unreadCountComplete: true,
    });
    activityFns.markAllActivityRead.mockResolvedValue({
        through: "2026-01-02T10:00:00.000Z",
        unreadCount: 0,
        unreadCountComplete: true,
    });
    activityCountState = {
        unreadCount: 2,
        unreadCountComplete: true,
        countStatus: "confirmed",
    };
    socketState = {
        connected: false,
        socket: { on: vi.fn(), off: vi.fn() },
    };
    getActivityMock.mockResolvedValue(makePage());
});

afterEach(() => {
    cleanup();
});

describe("ActivityPage route and states", () => {
    it.each([
        ["/activity?filter=all", "all"],
        ["/activity?filter=bogus", "all"],
        ["/activity?filter=", "all"],
    ])(
        "normalizes %s to /activity with replace and fetches the All page",
        async (entry, filter) => {
            renderActivity({ initialEntry: entry });

            await waitFor(() =>
                expect(screen.getByTestId("location")).toHaveTextContent(
                    "/activity|REPLACE",
                ),
            );
            expect(getActivityMock).toHaveBeenCalledWith({
                filter,
                limit: 20,
            });
            expect(
                screen.getByRole("heading", { level: 1, name: "Activity" }),
            ).toBeInTheDocument();
            expect(
                screen.getByText(i18n.t("activity:subtitle")),
            ).toBeInTheDocument();
            expect(
                screen.getByRole("navigation", { name: "Activity filters" }),
            ).toBeInTheDocument();
        },
    );

    it("keeps /activity?filter=unread canonical with the unread filter active", async () => {
        getActivityMock.mockResolvedValueOnce(
            makePage({ unreadCount: 0, unreadCountComplete: true }),
        );
        renderActivity({ initialEntry: "/activity?filter=unread" });

        await waitFor(() =>
            expect(getActivityMock).toHaveBeenCalledWith({
                filter: "unread",
                limit: 20,
            }),
        );
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/activity?filter=unread|POP",
        );
        const nav = screen.getByRole("navigation", {
            name: "Activity filters",
        });
        expect(
            within(nav).getByRole("link", { name: "Unread" }),
        ).toHaveAttribute("aria-current", "page");
        expect(
            within(nav).getByRole("link", { name: "All" }),
        ).toHaveAttribute("href", "/activity");

        expect(
            await screen.findByText("You're all caught up"),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "View all activity" }),
        ).toHaveAttribute("href", "/activity");
    });

    it("shows the initial skeleton while loading and the empty All state with a Chats link", async () => {
        const pending = deferred<ActivityPagePayload>();
        getActivityMock.mockReturnValueOnce(pending.promise);
        renderActivity();

        expect(
            screen.getByRole("status", { name: "Loading activity..." }),
        ).toBeInTheDocument();

        await resolveDeferred(pending, makePage());
        await waitFor(() =>
            expect(screen.getByText("No activity yet")).toBeInTheDocument(),
        );
        expect(
            screen.queryByRole("status", { name: "Loading activity..." }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Go to Chats" }),
        ).toHaveAttribute("href", "/chat");
    });

    it("shows the initial error with retry and recovers", async () => {
        getActivityMock
            .mockRejectedValueOnce({})
            .mockResolvedValueOnce(makePage());
        renderActivity();

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("Could not load activity.");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));

        await waitFor(() =>
            expect(screen.getByText("No activity yet")).toBeInTheDocument(),
        );
        expect(getActivityMock).toHaveBeenCalledTimes(2);
    });

    it("shows the stale-count banner with a localized retry action", async () => {
        renderActivity({
            unreadCount: 2,
            unreadCountComplete: true,
            countStatus: "stale",
        });

        expect(
            screen.getByText("Activity count may be out of date"),
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                "We couldn't refresh your unread activity count. Try again.",
            ),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
        expect(activityFns.refreshCount).toHaveBeenCalledTimes(1);
    });
});

describe("ActivityPage pagination", () => {
    it("loads more by cursor without duplicates, preserves focus, and applies list count snapshots with tokens captured immediately before each request", async () => {
        const calls: string[] = [];
        let token = 7;
        activityFns.captureListCountToken.mockImplementation(() => {
            calls.push("token");
            return token++;
        });
        const secondPage = deferred<ActivityPagePayload>();
        getActivityMock.mockImplementation((params) => {
            calls.push(`get:${params?.cursor ?? "first"}`);
            if (!params?.cursor) {
                return Promise.resolve(
                    makePage({
                        items: [
                            makeItem("a", {
                                createdAt: "2026-01-02T10:03:00.000Z",
                            }),
                            makeItem("b", {
                                createdAt: "2026-01-02T10:02:00.000Z",
                            }),
                        ],
                        nextCursor: "c1",
                        unreadCount: 5,
                        unreadCountComplete: true,
                    }),
                );
            }
            return secondPage.promise;
        });

        renderActivity();
        await waitForIds(["a", "b"]);
        expect(calls).toEqual(["token", "get:first"]);
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledWith(7, {
            unreadCount: 5,
            unreadCountComplete: true,
        });

        const loadMore = screen.getByRole("button", { name: "Load more" });
        expect(loadMore).toHaveClass("min-h-11");
        loadMore.focus();
        fireEvent.click(loadMore);

        await waitFor(() => expect(calls).toHaveLength(4));
        expect(calls).toEqual(["token", "get:first", "token", "get:c1"]);
        const loadingButton = screen.getByRole("button", {
            name: "Loading...",
        });
        expect(loadingButton).toHaveFocus();
        expect(loadingButton).toHaveAttribute("aria-disabled", "true");

        await resolveDeferred(
            secondPage,
            makePage({
                items: [
                    makeItem("b", {
                        createdAt: "2026-01-02T10:02:00.000Z",
                    }),
                    makeItem("c", {
                        createdAt: "2026-01-02T10:01:00.000Z",
                    }),
                ],
                nextCursor: null,
                unreadCount: 4,
                unreadCountComplete: true,
            }),
        );

        await waitForIds(["a", "b", "c"]);
        expect(activityFns.applyListCountSnapshot).toHaveBeenLastCalledWith(8, {
            unreadCount: 4,
            unreadCountComplete: true,
        });
        expect(
            screen.getByText("You've reached the end of your activity."),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Load more" }),
        ).not.toBeInTheDocument();
    });

    it("shows an additional-page error with a focused retry that reuses the cursor", async () => {
        getActivityMock
            .mockResolvedValueOnce(
                makePage({
                    items: [makeItem("a")],
                    nextCursor: "c1",
                    unreadCount: 1,
                    unreadCountComplete: true,
                }),
            )
            .mockRejectedValueOnce({})
            .mockResolvedValueOnce(
                makePage({
                    items: [makeItem("c")],
                    nextCursor: null,
                    unreadCount: 0,
                    unreadCountComplete: true,
                }),
            );

        renderActivity();
        await waitForIds(["a"]);
        const loadMore = screen.getByRole("button", { name: "Load more" });
        loadMore.focus();
        fireEvent.click(loadMore);

        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("Could not load more activity.");
        const retry = screen.getByRole("button", { name: "Try again" });
        expect(retry).toHaveFocus();
        fireEvent.click(retry);

        await waitForIds(["a", "c"]);
        expect(getActivityMock).toHaveBeenNthCalledWith(2, {
            filter: "all",
            limit: 20,
            cursor: "c1",
        });
        expect(getActivityMock).toHaveBeenNthCalledWith(3, {
            filter: "all",
            limit: 20,
            cursor: "c1",
        });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(
            screen.getByText("You've reached the end of your activity."),
        ).toBeInTheDocument();
    });
});

describe("ActivityPage live updates and read state", () => {
    it("prepends and dedupes activity:new at the top without writing the count or registering socket listeners", async () => {
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a")],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        renderActivity();
        await waitForIds(["a"]);

        const incoming = makeItem("new", {
            createdAt: "2026-01-02T10:05:00.000Z",
            actor: {
                _id: "u2",
                name: "Bia",
                publicId: "BIA",
                avatar: "",
            },
        });
        emit({ kind: "item", item: incoming });
        expect(getIds()).toEqual(["new", "a"]);
        expect(screen.getByText("Bia added new activity")).toBeInTheDocument();

        emit({ kind: "item", item: incoming });
        expect(getIds()).toEqual(["new", "a"]);
        expect(screen.getAllByText("Bia added new activity")).toHaveLength(1);

        emit({
            kind: "item",
            item: makeItem("a", { preview: "changed-preview" }),
        });
        expect(getIds()).toEqual(["new", "a"]);
        expect(screen.queryByText("changed-preview")).not.toBeInTheDocument();

        expect(activityFns.refreshCount).not.toHaveBeenCalled();
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledTimes(1);
        expect(socketState.socket.on).not.toHaveBeenCalled();
    });

    it("buffers activity:new away from the top and flushes, scrolls, and focuses on activation", async () => {
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a")],
                nextCursor: "c1",
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        renderActivity();
        await waitForIds(["a"]);

        const scroller = document.querySelector(
            ".custom-scrollbar",
        ) as HTMLDivElement;
        scroller.scrollTop = 300;
        fireEvent.scroll(scroller);

        emit({
            kind: "item",
            item: makeItem("new", {
                createdAt: "2026-01-02T10:05:00.000Z",
            }),
        });
        expect(getIds()).toEqual(["a"]);
        expect(
            screen.queryByText("preview-new"),
        ).not.toBeInTheDocument();
        const affordance = screen.getByRole("button", {
            name: "New activity",
        });
        fireEvent.click(affordance);

        await waitForIds(["new", "a"]);
        await waitFor(() =>
            expect(
                document.querySelector('[data-activity-id="new"]'),
            ).toHaveFocus(),
        );
        expect(scroller.scrollTop).toBe(0);
        expect(
            screen.queryByRole("button", { name: "New activity" }),
        ).not.toBeInTheDocument();
    });

    it("merges the first page with buffered items by ID, keeps REST authoritative, preserves read markers, and clears the merged buffer", async () => {
        const pending = deferred<ActivityPagePayload>();
        const calls: string[] = [];
        activityFns.captureListCountToken.mockImplementation(() => {
            calls.push("token");
            return 42;
        });
        getActivityMock.mockImplementation(() => {
            calls.push("get");
            return pending.promise;
        });

        renderActivity();
        expect(
            screen.getByRole("status", { name: "Loading activity..." }),
        ).toBeInTheDocument();

        emit({
            kind: "item",
            item: makeItem("b", {
                createdAt: "2026-01-02T10:02:00.000Z",
                preview: "buffer-b",
            }),
        });
        emit({
            kind: "item",
            item: makeItem("c", {
                createdAt: "2026-01-02T10:03:00.000Z",
            }),
        });
        emit({
            kind: "read",
            payload: {
                ids: ["c"],
                through: "2026-01-02T10:01:00.000Z",
                unreadCount: 99,
                unreadCountComplete: true,
            },
        });

        await resolveDeferred(
            pending,
            makePage({
                items: [
                    makeItem("a", {
                        createdAt: "2026-01-02T10:00:00.000Z",
                    }),
                    makeItem("b", {
                        createdAt: "2026-01-02T10:02:00.000Z",
                        preview: "server-b",
                    }),
                ],
                nextCursor: null,
                unreadCount: 3,
                unreadCountComplete: true,
            }),
        );

        await waitForIds(["c", "b", "a"]);
        expect(calls).toEqual(["token", "get"]);
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledWith(42, {
            unreadCount: 3,
            unreadCountComplete: true,
        });
        expect(getReadStates()).toEqual({
            c: "true",
            b: "false",
            a: "true",
        });
        expect(screen.getByText("server-b")).toBeInTheDocument();
        expect(screen.queryByText("buffer-b")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "New activity" }),
        ).not.toBeInTheDocument();

        emit({
            kind: "item",
            item: makeItem("c", {
                createdAt: "2026-01-02T10:03:00.000Z",
            }),
        });
        expect(getIds()).toEqual(["c", "b", "a"]);
    });

    it("applies read events monotonically for ids and the through cutoff without applying payload counts", async () => {
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [
                    makeItem("a", {
                        createdAt: "2026-01-02T10:00:00.000Z",
                    }),
                    makeItem("b", {
                        createdAt: "2026-01-02T10:02:00.000Z",
                    }),
                    makeItem("c", {
                        createdAt: "2026-01-02T10:05:00.000Z",
                    }),
                ],
                nextCursor: null,
                unreadCount: 3,
                unreadCountComplete: true,
            }),
        );
        renderActivity();
        await waitForIds(["c", "b", "a"]);

        emit({
            kind: "read",
            payload: {
                ids: ["b"],
                through: "2026-01-02T10:01:00.000Z",
                unreadCount: 99,
                unreadCountComplete: true,
            },
        });
        expect(getReadStates()).toEqual({
            c: "false",
            b: "true",
            a: "true",
        });

        emit({
            kind: "read",
            payload: {
                through: "2026-01-02T09:00:00.000Z",
                unreadCount: 98,
                unreadCountComplete: true,
            },
        });
        emit({
            kind: "read",
            payload: {
                ids: ["a"],
                through: "2026-01-02T09:00:00.000Z",
                unreadCount: 97,
                unreadCountComplete: true,
            },
        });
        emit({
            kind: "read",
            payload: {
                ids: ["b"],
                unreadCount: 85,
                unreadCountComplete: true,
            },
        });
        expect(getReadStates()).toEqual({
            c: "false",
            b: "true",
            a: "true",
        });
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledTimes(1);
    });

    it("marks one item optimistically, applies its confirmed read marker idempotently, and never applies the response count", async () => {
        const pending = deferred<ActivityReadPayload>();
        activityFns.markActivityRead.mockReturnValueOnce(pending.promise);
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a")],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        const view = renderActivity();
        await waitForIds(["a"]);

        const preventNavigation = (event: Event) => event.preventDefault();
        view.container.addEventListener("click", preventNavigation, true);
        const link = document.querySelector(
            '[data-activity-id="a"]',
        ) as HTMLAnchorElement;
        fireEvent.click(link);

        await waitFor(() =>
            expect(activityFns.markActivityRead).toHaveBeenCalledWith({
                ids: ["a"],
            }),
        );
        await waitFor(() => expect(link).toHaveAttribute("data-read", "true"));
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/activity|POP",
        );

        await resolveDeferred(pending, {
            ids: ["a"],
            unreadCount: 99,
            unreadCountComplete: true,
        });
        expect(link).toHaveAttribute("data-read", "true");
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledTimes(1);
        expect(toastMock.showToast).not.toHaveBeenCalled();
    });

    it("navigates in the same gesture when mark-one fails and shows an error toast without blocking navigation", async () => {
        activityFns.markActivityRead.mockRejectedValueOnce({});
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a")],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        const view = renderActivity();
        await waitForIds(["a"]);

        const link = document.querySelector(
            '[data-activity-id="a"]',
        ) as HTMLAnchorElement;
        fireEvent.click(link);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/chat/r1?message=m1|PUSH",
            ),
        );
        await waitFor(() =>
            expect(toastMock.showToast).toHaveBeenCalledWith({
                type: "error",
                message: "Could not mark this activity as read.",
            }),
        );
        expect(activityFns.markActivityRead).toHaveBeenCalledWith({
            ids: ["a"],
        });
        expect(activityFns.refreshCount).toHaveBeenCalledTimes(1);
        expect(view.getByTestId("chat-route")).toBeInTheDocument();
    });

    it("reverts optimistic read styling when mark-one fails without navigating", async () => {
        activityFns.markActivityRead.mockRejectedValueOnce({});
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a")],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        const view = renderActivity();
        await waitForIds(["a"]);

        const preventNavigation = (event: Event) => event.preventDefault();
        view.container.addEventListener("click", preventNavigation, true);
        const link = document.querySelector(
            '[data-activity-id="a"]',
        ) as HTMLAnchorElement;
        fireEvent.click(link);

        await waitFor(() =>
            expect(toastMock.showToast).toHaveBeenCalledWith({
                type: "error",
                message: "Could not mark this activity as read.",
            }),
        );
        expect(link).toHaveAttribute("data-read", "false");
        expect(activityFns.refreshCount).toHaveBeenCalledTimes(1);
    });

    it("marks all using the through cutoff, preserves newer items, announces success, and ignores payload count", async () => {
        const pending = deferred<ActivityReadPayload>();
        activityFns.markAllActivityRead.mockReturnValueOnce(pending.promise);
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [
                    makeItem("a", {
                        createdAt: "2026-01-02T10:00:00.000Z",
                    }),
                    makeItem("b", {
                        createdAt: "2026-01-02T10:03:00.000Z",
                    }),
                    makeItem("c", {
                        createdAt: "2026-01-02T10:05:00.000Z",
                    }),
                ],
                nextCursor: null,
                unreadCount: 3,
                unreadCountComplete: true,
            }),
        );
        renderActivity();
        await waitForIds(["c", "b", "a"]);

        fireEvent.click(
            screen.getByRole("button", { name: "Mark all as read" }),
        );
        await waitFor(() =>
            expect(activityFns.markAllActivityRead).toHaveBeenCalledTimes(1),
        );
        expect(
            screen.getByRole("button", { name: "Marking all as read..." }),
        ).toBeDisabled();

        await resolveDeferred(pending, {
            through: "2026-01-02T10:04:00.000Z",
            unreadCount: 99,
            unreadCountComplete: true,
        });

        await waitFor(() =>
            expect(getReadStates()).toEqual({
                c: "false",
                b: "true",
                a: "true",
            }),
        );
        expect(
            screen.getByText("All activity marked as read."),
        ).toBeInTheDocument();
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledTimes(1);
        expect(toastMock.showToast).not.toHaveBeenCalled();
    });

    it("keeps Mark all enabled for incomplete zero and null counts, and disabled only for exact zero or pending work", async () => {
        const view = renderActivity({
            unreadCount: 0,
            unreadCountComplete: true,
            countStatus: "confirmed",
        });
        expect(
            screen.getByRole("button", { name: "Mark all as read" }),
        ).toBeDisabled();

        view.rerenderActivity({
            unreadCount: 0,
            unreadCountComplete: false,
            countStatus: "confirmed",
        });
        expect(
            screen.getByRole("button", { name: "Mark all as read" }),
        ).toBeEnabled();

        view.rerenderActivity({
            unreadCount: null,
            unreadCountComplete: false,
            countStatus: "loading",
        });
        expect(
            screen.getByRole("button", { name: "Mark all as read" }),
        ).toBeEnabled();

        const pending = deferred<ActivityReadPayload>();
        activityFns.markAllActivityRead.mockReturnValueOnce(pending.promise);
        fireEvent.click(
            screen.getByRole("button", { name: "Mark all as read" }),
        );
        await waitFor(() =>
            expect(activityFns.markAllActivityRead).toHaveBeenCalledTimes(1),
        );
        expect(
            screen.getByRole("button", { name: "Marking all as read..." }),
        ).toBeDisabled();
        await resolveDeferred(pending, {
            through: "2026-01-02T10:00:00.000Z",
            unreadCount: 0,
            unreadCountComplete: true,
        });
    });

    it("announces Mark all failure, triggers reconciliation, and leaves rows unread without fabricating a count", async () => {
        activityFns.markAllActivityRead.mockRejectedValueOnce({});
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a"), makeItem("b")],
                nextCursor: null,
                unreadCount: 2,
                unreadCountComplete: true,
            }),
        );
        renderActivity();
        await waitForIds(["b", "a"]);

        fireEvent.click(
            screen.getByRole("button", { name: "Mark all as read" }),
        );
        await waitFor(() =>
            expect(toastMock.showToast).toHaveBeenCalledWith({
                type: "error",
                message: "Could not mark all activity as read.",
            }),
        );
        expect(
            screen.getByText("Could not mark all activity as read."),
        ).toBeInTheDocument();
        expect(activityFns.refreshCount).toHaveBeenCalledTimes(1);
        expect(getReadStates()).toEqual({ b: "false", a: "false" });
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledTimes(1);
    });

    it("removes read buffered items from the Unread filter and drops read activity:new events in Unread", async () => {
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [makeItem("a")],
                nextCursor: "c1",
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        renderActivity({ initialEntry: "/activity?filter=unread" });
        await waitForIds(["a"]);
        expect(getActivityMock).toHaveBeenCalledWith({
            filter: "unread",
            limit: 20,
        });

        const scroller = document.querySelector(
            ".custom-scrollbar",
        ) as HTMLDivElement;
        scroller.scrollTop = 300;
        fireEvent.scroll(scroller);
        emit({
            kind: "item",
            item: makeItem("b", {
                createdAt: "2026-01-02T10:05:00.000Z",
            }),
        });
        expect(
            screen.getByRole("button", { name: "New activity" }),
        ).toBeInTheDocument();

        emit({
            kind: "read",
            payload: {
                ids: ["b"],
                unreadCount: 0,
                unreadCountComplete: true,
            },
        });
        expect(
            screen.queryByRole("button", { name: "New activity" }),
        ).not.toBeInTheDocument();
        expect(getIds()).toEqual(["a"]);

        scroller.scrollTop = 0;
        fireEvent.scroll(scroller);
        emit({
            kind: "item",
            item: makeItem("read-event", {
                createdAt: "2026-01-02T10:06:00.000Z",
                readAt: "2026-01-02T10:06:00.000Z",
            }),
        });
        expect(getIds()).toEqual(["a"]);
        expect(
            screen.queryByRole("button", { name: "New activity" }),
        ).not.toBeInTheDocument();
    });

    it("navigates read friend-request targets without issuing a read mutation", async () => {
        getActivityMock.mockResolvedValueOnce(
            makePage({
                items: [
                    makeItem("friend", {
                        type: "friend_request",
                        room: null,
                        readAt: "2026-01-02T10:10:00.000Z",
                        target: { kind: "friends", tab: "incoming" },
                    }),
                ],
                nextCursor: null,
                unreadCount: 0,
                unreadCountComplete: true,
            }),
        );
        renderActivity();
        await waitForIds(["friend"]);

        const link = document.querySelector(
            '[data-activity-id="friend"]',
        ) as HTMLAnchorElement;
        expect(link).toHaveAttribute("href", "/friends?tab=incoming");
        fireEvent.click(link);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/friends?tab=incoming|PUSH",
            ),
        );
        expect(screen.getByTestId("friends-route")).toBeInTheDocument();
        expect(activityFns.markActivityRead).not.toHaveBeenCalled();
    });
});

describe("ActivityPage filter and recovery races", () => {
    it("discards stale responses after a filter switch, preserves focus, applies only the new snapshot, and evaluates later events against the new filter", async () => {
        const allPending = deferred<ActivityPagePayload>();
        const unreadPending = deferred<ActivityPagePayload>();
        activityFns.captureListCountToken
            .mockReturnValueOnce(1)
            .mockReturnValueOnce(2);
        getActivityMock.mockImplementation((params) =>
            params?.filter === "unread"
                ? unreadPending.promise
                : allPending.promise,
        );

        renderActivity();
        await waitFor(() =>
            expect(getActivityMock).toHaveBeenCalledWith({
                filter: "all",
                limit: 20,
            }),
        );

        const nav = screen.getByRole("navigation", {
            name: "Activity filters",
        });
        const unreadLink = within(nav).getByRole("link", {
            name: "Unread",
        });
        unreadLink.focus();
        fireEvent.click(unreadLink);

        await waitFor(() =>
            expect(getActivityMock).toHaveBeenCalledWith({
                filter: "unread",
                limit: 20,
            }),
        );
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/activity?filter=unread|PUSH",
        );

        await resolveDeferred(
            unreadPending,
            makePage({
                items: [
                    makeItem("u", {
                        createdAt: "2026-01-02T10:06:00.000Z",
                    }),
                ],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        await waitForIds(["u"]);
        expect(
            within(nav).getByRole("link", { name: "Unread" }),
        ).toHaveFocus();

        await resolveDeferred(
            allPending,
            makePage({
                items: [makeItem("old")],
                nextCursor: null,
                unreadCount: 9,
                unreadCountComplete: true,
            }),
        );
        expect(getIds()).toEqual(["u"]);
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledTimes(1);
        expect(activityFns.applyListCountSnapshot).toHaveBeenCalledWith(2, {
            unreadCount: 1,
            unreadCountComplete: true,
        });

        emit({
            kind: "item",
            item: makeItem("read-new", {
                createdAt: "2026-01-02T10:08:00.000Z",
                readAt: "2026-01-02T10:08:00.000Z",
            }),
        });
        expect(getIds()).toEqual(["u"]);
        emit({
            kind: "item",
            item: makeItem("unread-new", {
                createdAt: "2026-01-02T10:07:00.000Z",
            }),
        });
        expect(getIds()).toEqual(["unread-new", "u"]);
    });

    it("refetches count and first page on reconnect at the top, skipping the initial connect", async () => {
        getActivityMock.mockResolvedValue(
            makePage({
                items: [makeItem("a")],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        const view = renderActivity({ connected: false });
        await waitForIds(["a"]);
        expect(getActivityMock).toHaveBeenCalledTimes(1);

        view.rerenderActivity({ connected: true });
        await act(async () => {
            await Promise.resolve();
        });
        expect(activityFns.refreshCount).not.toHaveBeenCalled();
        expect(getActivityMock).toHaveBeenCalledTimes(1);

        view.rerenderActivity({ connected: false });
        view.rerenderActivity({ connected: true });
        await waitFor(() =>
            expect(activityFns.refreshCount).toHaveBeenCalledTimes(1),
        );
        await waitFor(() =>
            expect(getActivityMock).toHaveBeenCalledTimes(2),
        );
    });

    it("refetches only the count and shows the New activity affordance on reconnect away from the top", async () => {
        getActivityMock.mockResolvedValue(
            makePage({
                items: [makeItem("a")],
                nextCursor: "c1",
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        const view = renderActivity({ connected: true });
        await waitForIds(["a"]);

        const scroller = document.querySelector(
            ".custom-scrollbar",
        ) as HTMLDivElement;
        scroller.scrollTop = 400;
        fireEvent.scroll(scroller);

        view.rerenderActivity({ connected: false });
        view.rerenderActivity({ connected: true });
        await waitFor(() =>
            expect(activityFns.refreshCount).toHaveBeenCalledTimes(1),
        );
        expect(getActivityMock).toHaveBeenCalledTimes(1);
        const affordance = screen.getByRole("button", {
            name: "New activity",
        });
        fireEvent.click(affordance);

        await waitFor(() =>
            expect(getActivityMock).toHaveBeenCalledTimes(2),
        );
        await waitFor(() =>
            expect(
                document.querySelector('[data-activity-id="a"]'),
            ).toHaveFocus(),
        );
        expect(scroller.scrollTop).toBe(0);
    });

    it("recovers on the browser online event at the top and away from the top", async () => {
        getActivityMock.mockResolvedValue(
            makePage({
                items: [makeItem("a")],
                nextCursor: null,
                unreadCount: 1,
                unreadCountComplete: true,
            }),
        );
        renderActivity({ connected: false });
        await waitForIds(["a"]);

        const scroller = document.querySelector(
            ".custom-scrollbar",
        ) as HTMLDivElement;
        scroller.scrollTop = 300;
        fireEvent.scroll(scroller);

        act(() => {
            window.dispatchEvent(new Event("online"));
        });
        await waitFor(() =>
            expect(activityFns.refreshCount).toHaveBeenCalledTimes(1),
        );
        expect(getActivityMock).toHaveBeenCalledTimes(1);
        expect(
            screen.getByRole("button", { name: "New activity" }),
        ).toBeInTheDocument();

        scroller.scrollTop = 0;
        fireEvent.scroll(scroller);
        act(() => {
            window.dispatchEvent(new Event("online"));
        });
        await waitFor(() =>
            expect(activityFns.refreshCount).toHaveBeenCalledTimes(2),
        );
        await waitFor(() =>
            expect(getActivityMock).toHaveBeenCalledTimes(2),
        );
    });
});
