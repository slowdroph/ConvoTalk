import { StrictMode, useEffect, useMemo, type ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
import type { ActivityContextType } from "../../contexts/ActivityContext";
import type {
    ActivityItemPayload,
    ActivityReadPayload,
    ActivityUnreadCountPayload,
    User,
} from "../../types";
import type { ActivityProviderEvent } from "../../features/activity/types";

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
    connected: boolean;
    listenerCount: (event: string) => number;
    emit: (event: string, payload?: unknown) => void;
    handlersFor: (event: string) => Handler[];
}

function createFakeSocket(): FakeSocket {
    const handlers = new Map<string, Set<Handler>>();
    const socket = {
        connected: true,
        on: vi.fn((event: string, handler: Handler) => {
            const set = handlers.get(event) ?? new Set<Handler>();
            set.add(handler);
            handlers.set(event, set);
        }),
        off: vi.fn((event: string, handler: Handler) => {
            const set = handlers.get(event);
            if (!set) return;
            set.delete(handler);
            if (set.size === 0) handlers.delete(event);
        }),
        listenerCount: (event: string) => handlers.get(event)?.size ?? 0,
        emit: (event: string, payload?: unknown) => {
            for (const handler of [...(handlers.get(event) ?? [])]) {
                handler(payload);
            }
        },
        handlersFor: (event: string) => [...(handlers.get(event) ?? [])],
    };
    return socket;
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

const USER_A = { _id: "user-a", name: "Ana" } as User;
const USER_B = { _id: "user-b", name: "Bia" } as User;

function makeItem(
    id: string,
    overrides: Partial<ActivityItemPayload> = {},
): ActivityItemPayload {
    return {
        id,
        type: "mention",
        createdAt: "2026-01-02T00:00:00.000Z",
        readAt: null,
        actor: null,
        room: null,
        target: { kind: "room", roomId: "room-1" },
        ...overrides,
    };
}

function makeRead(
    overrides: Partial<ActivityReadPayload> = {},
): ActivityReadPayload {
    return {
        unreadCount: 0,
        unreadCountComplete: true,
        ...overrides,
    };
}

let latest!: ActivityContextType;
let events: ActivityProviderEvent[] = [];

function Probe() {
    const context = useActivity();
    const subscribe = context.subscribe;
    useEffect(() => {
        latest = context;
    });
    useEffect(() => {
        return subscribe((event) => {
            events.push(event);
        });
    }, [subscribe]);
    return null;
}

function TestHarness({
    user,
    socket,
    connected,
}: {
    user: User | null;
    socket: FakeSocket | null;
    connected: boolean;
}) {
    const authValue = useMemo<AuthContextType>(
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
    const socketValue = useMemo<SocketContextType>(
        () => ({
            socket: socket as unknown as Socket | null,
            onlineUsers: [],
            connected,
            reconnecting: false,
            reconnectAttempt: 0,
            hasConnectedOnce: connected,
        }),
        [connected, socket],
    );
    return (
        <AuthContext.Provider value={authValue}>
            <SocketContext.Provider value={socketValue}>
                <ActivityProvider>
                    <Probe />
                </ActivityProvider>
            </SocketContext.Provider>
        </AuthContext.Provider>
    );
}

function renderProvider({
    user = USER_A,
    socket = null,
    connected = false,
    strict = false,
}: {
    user?: User | null;
    socket?: FakeSocket | null;
    connected?: boolean;
    strict?: boolean;
} = {}) {
    const build = (
        nextUser: User | null,
        nextSocket: FakeSocket | null,
        nextConnected: boolean,
    ): ReactNode => {
        const tree = (
            <TestHarness
                user={nextUser}
                socket={nextSocket}
                connected={nextConnected}
            />
        );
        return strict ? <StrictMode>{tree}</StrictMode> : tree;
    };
    const view = render(build(user, socket, connected));
    return {
        ...view,
        rerenderProvider: (next: {
            user?: User | null;
            socket?: FakeSocket | null;
            connected?: boolean;
        }) =>
            view.rerender(
                build(
                    next.user === undefined ? user : next.user,
                    next.socket === undefined ? socket : next.socket,
                    next.connected === undefined
                        ? connected
                        : next.connected,
                ),
            ),
    };
}

async function flush() {
    await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
    });
}

async function emit(
    socket: FakeSocket,
    event: string,
    payload?: unknown,
) {
    await act(async () => {
        socket.emit(event, payload);
        await Promise.resolve();
    });
}

async function resolveDeferred<T>(
    pending: ReturnType<typeof deferred<T>>,
    value: T,
) {
    await act(async () => {
        pending.resolve(value);
        await Promise.resolve();
        await Promise.resolve();
    });
}

async function rejectDeferred<T>(
    pending: ReturnType<typeof deferred<T>>,
    reason: unknown,
) {
    await act(async () => {
        pending.reject(reason);
        await Promise.resolve();
        await Promise.resolve();
    });
}

async function waitForConfirmed(count: number, complete = true) {
    await waitFor(() => {
        expect(latest.countStatus).toBe("confirmed");
        expect(latest.unreadCount).toBe(count);
        expect(latest.unreadCountComplete).toBe(complete);
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    service.getActivity.mockReset();
    service.getActivityUnreadCount.mockReset();
    service.markActivityRead.mockReset();
    service.markAllActivityRead.mockReset();
    service.getActivityUnreadCount.mockResolvedValue({
        unreadCount: 3,
        unreadCountComplete: true,
    });
    events = [];
    latest = undefined as unknown as ActivityContextType;
});

describe("ActivityProvider lifecycle and socket ownership", () => {
    it("aguarda socket não nulo e registra um único par de listeners ao criar o socket", async () => {
        const view = renderProvider({ connected: false });
        await waitForConfirmed(3);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);

        const socket = createFakeSocket();
        view.rerenderProvider({ socket });
        expect(socket.listenerCount("activity:new")).toBe(1);
        expect(socket.listenerCount("activity:read")).toBe(1);
        expect(
            socket.on.mock.calls.filter(([event]) => event === "activity:new"),
        ).toHaveLength(1);
        expect(
            socket.on.mock.calls.filter(([event]) => event === "activity:read"),
        ).toHaveLength(1);

        view.rerenderProvider({ socket });
        expect(socket.listenerCount("activity:new")).toBe(1);
        expect(socket.listenerCount("activity:read")).toBe(1);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);
    });

    it("não duplica listeners nem requisição inicial sob Strict Mode", async () => {
        const socket = createFakeSocket();
        renderProvider({ socket, connected: false, strict: true });
        await waitForConfirmed(3);

        expect(socket.listenerCount("activity:new")).toBe(1);
        expect(socket.listenerCount("activity:read")).toBe(1);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);

        await emit(socket, "activity:new", makeItem("item-1"));
        expect(events).toHaveLength(1);
        expect(events[0]).toEqual({
            kind: "item",
            item: makeItem("item-1"),
        });
    });

    it("remove listeners no unmount e ignora o socket antigo após socket swap", async () => {
        const socket1 = createFakeSocket();
        const view = renderProvider({ socket: socket1, connected: true });
        await waitForConfirmed(3);
        const staleNewHandler = socket1.handlersFor("activity:new")[0];
        expect(socket1.listenerCount("activity:new")).toBe(1);

        const socket2 = createFakeSocket();
        view.rerenderProvider({ socket: socket2 });
        expect(socket1.listenerCount("activity:new")).toBe(0);
        expect(socket1.listenerCount("activity:read")).toBe(0);
        expect(socket2.listenerCount("activity:new")).toBe(1);
        expect(socket2.listenerCount("activity:read")).toBe(1);

        const callsBefore = service.getActivityUnreadCount.mock.calls.length;
        await act(async () => {
            staleNewHandler?.(makeItem("stale-item"));
            await Promise.resolve();
        });
        expect(events).toHaveLength(0);
        expect(service.getActivityUnreadCount.mock.calls.length).toBe(
            callsBefore,
        );

        view.unmount();
        expect(socket2.listenerCount("activity:new")).toBe(0);
        expect(socket2.listenerCount("activity:read")).toBe(0);
    });

    it("limpa estado, listeners e ignora resposta tardia após logout", async () => {
        const initial = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount.mockImplementationOnce(
            () => initial.promise,
        );
        const socket = createFakeSocket();
        const view = renderProvider({ socket, connected: true });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);
        const staleHandler = socket.handlersFor("activity:new")[0];

        view.rerenderProvider({ user: null });
        expect(latest.unreadCount).toBeNull();
        expect(latest.unreadCountComplete).toBe(false);
        expect(latest.countStatus).toBe("loading");
        expect(socket.listenerCount("activity:new")).toBe(0);
        expect(socket.listenerCount("activity:read")).toBe(0);

        await resolveDeferred(initial, {
            unreadCount: 9,
            unreadCountComplete: true,
        });
        expect(latest.unreadCount).toBeNull();
        expect(latest.countStatus).toBe("loading");

        await act(async () => {
            staleHandler?.(makeItem("late-item"));
            await Promise.resolve();
        });
        expect(events).toHaveLength(0);
    });

    it("isola troca de usuário e descarta GET antigo fora de ordem", async () => {
        const getA = deferred<ActivityUnreadCountPayload>();
        const getB = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockImplementationOnce(() => getA.promise)
            .mockImplementationOnce(() => getB.promise);
        const socket = createFakeSocket();
        const view = renderProvider({ socket, connected: true });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);

        view.rerenderProvider({ user: USER_B });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        expect(socket.listenerCount("activity:new")).toBe(1);
        expect(socket.listenerCount("activity:read")).toBe(1);

        await resolveDeferred(getB, {
            unreadCount: 2,
            unreadCountComplete: false,
        });
        await waitForConfirmed(2, false);

        await resolveDeferred(getA, {
            unreadCount: 9,
            unreadCountComplete: true,
        });
        expect(latest.unreadCount).toBe(2);
        expect(latest.unreadCountComplete).toBe(false);
        expect(latest.countStatus).toBe("confirmed");
    });

    it("ignora POST pendente da sessão anterior após troca de usuário", async () => {
        const post = deferred<ActivityReadPayload>();
        service.markActivityRead.mockImplementationOnce(() => post.promise);
        const socket = createFakeSocket();
        const view = renderProvider({ socket, connected: true });
        await waitForConfirmed(3);

        let pending!: Promise<ActivityReadPayload>;
        act(() => {
            pending = latest.markActivityRead({ ids: ["item-a"] });
        });
        expect(service.markActivityRead).toHaveBeenCalledWith({
            ids: ["item-a"],
        });
        expect(latest.countStatus).toBe("reconciling");

        service.getActivityUnreadCount.mockResolvedValueOnce({
            unreadCount: 1,
            unreadCountComplete: true,
        });
        view.rerenderProvider({ user: USER_B });
        await waitForConfirmed(1);
        const callsBeforePost = service.getActivityUnreadCount.mock.calls.length;

        await resolveDeferred(post, {
            ids: ["item-a"],
            unreadCount: 0,
            unreadCountComplete: true,
        });
        await pending;
        expect(events).toHaveLength(0);
        expect(latest.unreadCount).toBe(1);
        expect(latest.countStatus).toBe("confirmed");
        expect(service.getActivityUnreadCount.mock.calls.length).toBe(
            callsBeforePost,
        );
    });
});

describe("ActivityProvider count consistency", () => {
    it("activity:new não incrementa contagem e reconcilia via GET", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        await emit(socket, "activity:new", makeItem("item-a"));
        expect(events).toEqual([{ kind: "item", item: makeItem("item-a") }]);
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(reconcile, {
            unreadCount: 6,
            unreadCountComplete: true,
        });
        await waitForConfirmed(6);
    });

    it("deduplica activity:new pelo id sem fanout duplicado nem follow-up extra", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 2,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(2);

        await emit(socket, "activity:new", makeItem("same-id"));
        await emit(socket, "activity:new", makeItem("same-id"));
        expect(events).toHaveLength(1);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(reconcile, {
            unreadCount: 3,
            unreadCountComplete: true,
        });
        await waitForConfirmed(3);
        await flush();
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
    });

    it("activity:read encaminha o payload aos subscribers e nunca aplica a contagem do payload", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        const readPayload = makeRead({
            ids: ["item-a"],
            through: "2026-01-02T00:00:00.000Z",
            unreadCount: 0,
            unreadCountComplete: true,
        });
        await emit(socket, "activity:read", readPayload);
        expect(events).toEqual([{ kind: "read", payload: readPayload }]);
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(reconcile, {
            unreadCount: 4,
            unreadCountComplete: false,
        });
        await waitForConfirmed(4, false);
    });

    it("eventos de read fora de ordem não causam decremento artificial e coalescem a reconciliação", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        const newer = makeRead({ ids: ["b"], unreadCount: 2 });
        const older = makeRead({ ids: ["a"], unreadCount: 4 });
        await emit(socket, "activity:read", newer);
        await emit(socket, "activity:read", older);
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        expect(events.map((event) => event.kind)).toEqual(["read", "read"]);

        await resolveDeferred(reconcile, {
            unreadCount: 3,
            unreadCountComplete: true,
        });
        await waitForConfirmed(3);
    });

    it("activity:read repetidos continuam sendo encaminhados e geram no máximo um follow-up", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 3,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise)
            .mockResolvedValueOnce({
                unreadCount: 2,
                unreadCountComplete: true,
            });
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(3);

        const readPayload = makeRead({
            ids: ["item-a"],
            through: "2026-01-02T00:00:00.000Z",
        });
        await emit(socket, "activity:read", readPayload);
        await emit(socket, "activity:read", readPayload);
        expect(events).toEqual([
            { kind: "read", payload: readPayload },
            { kind: "read", payload: readPayload },
        ]);
        expect(latest.unreadCount).toBe(3);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(reconcile, {
            unreadCount: 2,
            unreadCountComplete: true,
        });
        await waitForConfirmed(2);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
        await flush();
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
    });

    it("POST read não confirma contagem diretamente e reconcilia por GET", async () => {
        const post = deferred<ActivityReadPayload>();
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.markActivityRead.mockImplementationOnce(() => post.promise);
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        let pending!: Promise<ActivityReadPayload>;
        act(() => {
            pending = latest.markActivityRead({ ids: ["item-a"] });
        });
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);

        const response = {
            ids: ["item-a"],
            unreadCount: 0,
            unreadCountComplete: true,
        };
        await resolveDeferred(post, response);
        await expect(pending).resolves.toEqual(response);
        expect(events).toEqual([{ kind: "read", payload: response }]);
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(reconcile, {
            unreadCount: 4,
            unreadCountComplete: true,
        });
        await waitForConfirmed(4);
    });

    it("POST antigo respondendo depois de reconciliação mais recente só invalida e agenda novo GET", async () => {
        const post = deferred<ActivityReadPayload>();
        const olderGet = deferred<ActivityUnreadCountPayload>();
        const followUpGet = deferred<ActivityUnreadCountPayload>();
        service.markActivityRead.mockImplementationOnce(() => post.promise);
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => olderGet.promise)
            .mockImplementationOnce(() => followUpGet.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        let pending!: Promise<ActivityReadPayload>;
        act(() => {
            pending = latest.markActivityRead({ ids: ["item-a"] });
        });
        act(() => {
            latest.refreshCount();
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        await resolveDeferred(olderGet, {
            unreadCount: 2,
            unreadCountComplete: true,
        });
        await waitForConfirmed(2);

        const staleResponse = {
            ids: ["item-a"],
            unreadCount: 0,
            unreadCountComplete: true,
        };
        await resolveDeferred(post, staleResponse);
        await expect(pending).resolves.toEqual(staleResponse);
        expect(latest.unreadCount).toBe(2);
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
        expect(events).toEqual([{ kind: "read", payload: staleResponse }]);

        await resolveDeferred(followUpGet, {
            unreadCount: 1,
            unreadCountComplete: true,
        });
        await waitForConfirmed(1);
    });

    it("falha inicial fica stale sem snapshot e recupera em trigger", async () => {
        service.getActivityUnreadCount
            .mockRejectedValueOnce(new Error("network"))
            .mockResolvedValueOnce({
                unreadCount: 0,
                unreadCountComplete: false,
            });
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitFor(() => expect(latest.countStatus).toBe("stale"));
        expect(latest.unreadCount).toBeNull();
        expect(latest.unreadCountComplete).toBe(false);

        act(() => {
            latest.refreshCount();
        });
        await waitForConfirmed(0, false);
        expect(latest.unreadCountComplete).toBe(false);
    });

    it("falha de reconciliação mantém stale sem loop e preserva último snapshot", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        await emit(socket, "activity:read", makeRead({ ids: ["item-a"] }));
        await rejectDeferred(reconcile, new Error("offline"));
        expect(latest.countStatus).toBe("stale");
        expect(latest.unreadCount).toBe(5);
        expect(latest.unreadCountComplete).toBe(true);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await flush();
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        service.getActivityUnreadCount.mockResolvedValueOnce({
            unreadCount: 4,
            unreadCountComplete: true,
        });
        act(() => {
            window.dispatchEvent(new Event("online"));
        });
        await waitForConfirmed(4);
    });

    it("falha de POST não fabrica decremento e agenda reconciliação", async () => {
        const reconcile = deferred<ActivityUnreadCountPayload>();
        service.markActivityRead.mockRejectedValueOnce(new Error("fail"));
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => reconcile.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        await act(async () => {
            await expect(
                latest.markActivityRead({ ids: ["item-a"] }),
            ).rejects.toThrow("fail");
        });
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");
        expect(events).toHaveLength(0);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(reconcile, {
            unreadCount: 5,
            unreadCountComplete: true,
        });
        await waitForConfirmed(5);
    });
});

describe("ActivityProvider concurrency, ordering and recovery", () => {
    it("evento durante GET invalida a resposta em voo e executa um único follow-up", async () => {
        const first = deferred<ActivityUnreadCountPayload>();
        const followUp = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockImplementationOnce(() => first.promise)
            .mockImplementationOnce(() => followUp.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        expect(latest.countStatus).toBe("loading");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);

        await emit(socket, "activity:new", makeItem("item-a"));
        expect(latest.countStatus).toBe("reconciling");
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);

        await resolveDeferred(first, {
            unreadCount: 9,
            unreadCountComplete: true,
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        expect(latest.unreadCount).toBeNull();
        expect(latest.countStatus).toBe("reconciling");

        await resolveDeferred(followUp, {
            unreadCount: 1,
            unreadCountComplete: true,
        });
        await waitForConfirmed(1);
    });

    it("resposta GET antiga não sobrescreve snapshot de lista aceito depois do início do GET", async () => {
        const slowGet = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => slowGet.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        const token = latest.captureListCountToken();
        act(() => {
            latest.refreshCount();
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        let accepted = false;
        act(() => {
            accepted = latest.applyListCountSnapshot(token, {
                unreadCount: 7,
                unreadCountComplete: true,
            });
        });
        expect(accepted).toBe(true);
        expect(latest.unreadCount).toBe(7);
        expect(latest.countStatus).toBe("confirmed");

        await resolveDeferred(slowGet, {
            unreadCount: 11,
            unreadCountComplete: true,
        });
        expect(latest.unreadCount).toBe(7);
        expect(latest.countStatus).toBe("confirmed");
    });

    it("token de lista é invalidado por evento, auth e snapshot aceito; aceite avança epoch", async () => {
        const eventGet = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => eventGet.promise)
            .mockResolvedValueOnce({
                unreadCount: 6,
                unreadCountComplete: true,
            });
        const socket = createFakeSocket();
        const view = renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        const token = latest.captureListCountToken();
        await emit(socket, "activity:new", makeItem("item-a"));
        let rejected = true;
        act(() => {
            rejected = latest.applyListCountSnapshot(token, {
                unreadCount: 99,
                unreadCountComplete: true,
            });
        });
        expect(rejected).toBe(false);
        expect(latest.unreadCount).toBe(5);

        await resolveDeferred(eventGet, {
            unreadCount: 6,
            unreadCountComplete: true,
        });
        await waitForConfirmed(6);

        const acceptedToken = latest.captureListCountToken();
        let accepted = false;
        act(() => {
            accepted = latest.applyListCountSnapshot(acceptedToken, {
                unreadCount: 2,
                unreadCountComplete: false,
            });
        });
        expect(accepted).toBe(true);
        expect(latest.unreadCount).toBe(2);
        expect(latest.unreadCountComplete).toBe(false);
        expect(latest.countStatus).toBe("confirmed");

        let staleAccepted = true;
        service.getActivityUnreadCount.mockResolvedValueOnce({
            unreadCount: 2,
            unreadCountComplete: false,
        });
        act(() => {
            staleAccepted = latest.applyListCountSnapshot(acceptedToken, {
                unreadCount: 0,
                unreadCountComplete: true,
            });
        });
        expect(staleAccepted).toBe(false);
        await flush();

        const tokenBeforeSwitch = latest.captureListCountToken();
        service.getActivityUnreadCount.mockResolvedValueOnce({
            unreadCount: 1,
            unreadCountComplete: true,
        });
        view.rerenderProvider({ user: USER_B });
        await waitForConfirmed(1);
        let switchAccepted = true;
        act(() => {
            switchAccepted = latest.applyListCountSnapshot(
                tokenBeforeSwitch,
                { unreadCount: 42, unreadCountComplete: true },
            );
        });
        expect(switchAccepted).toBe(false);
        expect(latest.unreadCount).toBe(1);
    });

    it("single-flight coalesce várias invalidações em uma única requisição adicional", async () => {
        const first = deferred<ActivityUnreadCountPayload>();
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => first.promise)
            .mockResolvedValueOnce({
                unreadCount: 7,
                unreadCountComplete: true,
            });
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        await emit(socket, "activity:new", makeItem("item-1"));
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        await emit(socket, "activity:new", makeItem("item-2"));
        await emit(socket, "activity:read", makeRead({ ids: ["item-1"] }));
        act(() => {
            latest.refreshCount();
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(first, {
            unreadCount: 6,
            unreadCountComplete: true,
        });
        await waitForConfirmed(7);
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
    });

    it("duas mutações concorrentes de leitura convergem com um único follow-up", async () => {
        const postA = deferred<ActivityReadPayload>();
        const postB = deferred<ActivityReadPayload>();
        const firstGet = deferred<ActivityUnreadCountPayload>();
        const followUpGet = deferred<ActivityUnreadCountPayload>();
        service.markActivityRead
            .mockImplementationOnce(() => postA.promise)
            .mockImplementationOnce(() => postB.promise);
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => firstGet.promise)
            .mockImplementationOnce(() => followUpGet.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        let pendingA!: Promise<ActivityReadPayload>;
        let pendingB!: Promise<ActivityReadPayload>;
        act(() => {
            pendingA = latest.markActivityRead({ ids: ["a"] });
            pendingB = latest.markActivityRead({ ids: ["b"] });
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(1);
        expect(latest.countStatus).toBe("reconciling");

        await resolveDeferred(postA, {
            ids: ["a"],
            unreadCount: 4,
            unreadCountComplete: true,
        });
        await pendingA;
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

        await resolveDeferred(postB, {
            ids: ["b"],
            unreadCount: 3,
            unreadCountComplete: true,
        });
        await pendingB;
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        expect(latest.unreadCount).toBe(5);

        await resolveDeferred(firstGet, {
            unreadCount: 4,
            unreadCountComplete: true,
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
        expect(latest.unreadCount).toBe(5);
        expect(latest.countStatus).toBe("reconciling");

        await resolveDeferred(followUpGet, {
            unreadCount: 3,
            unreadCountComplete: true,
        });
        await waitForConfirmed(3);
        expect(events.map((event) => event.kind)).toEqual(["read", "read"]);
    });

    it("mark-all concorrendo com mark-one não fabrica decremento e converge", async () => {
        const postAll = deferred<ActivityReadPayload>();
        const postOne = deferred<ActivityReadPayload>();
        const firstGet = deferred<ActivityUnreadCountPayload>();
        const followUpGet = deferred<ActivityUnreadCountPayload>();
        service.markAllActivityRead.mockImplementationOnce(() => postAll.promise);
        service.markActivityRead.mockImplementationOnce(() => postOne.promise);
        service.getActivityUnreadCount
            .mockResolvedValueOnce({
                unreadCount: 5,
                unreadCountComplete: true,
            })
            .mockImplementationOnce(() => firstGet.promise)
            .mockImplementationOnce(() => followUpGet.promise);
        const socket = createFakeSocket();
        renderProvider({ socket, connected: true });
        await waitForConfirmed(5);

        let pendingAll!: Promise<ActivityReadPayload>;
        let pendingOne!: Promise<ActivityReadPayload>;
        act(() => {
            pendingAll = latest.markAllActivityRead();
            pendingOne = latest.markActivityRead({ ids: ["x"] });
        });
        expect(service.markAllActivityRead).toHaveBeenCalledTimes(1);
        expect(service.markActivityRead).toHaveBeenCalledWith({
            ids: ["x"],
        });

        await resolveDeferred(postOne, {
            ids: ["x"],
            unreadCount: 4,
            unreadCountComplete: true,
        });
        await pendingOne;
        await resolveDeferred(postAll, {
            through: "2026-01-03T00:00:00.000Z",
            unreadCount: 0,
            unreadCountComplete: true,
        });
        await pendingAll;
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);
        expect(latest.unreadCount).toBe(5);

        await resolveDeferred(firstGet, {
            unreadCount: 4,
            unreadCountComplete: true,
        });
        expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
        expect(latest.unreadCount).toBe(5);

        await resolveDeferred(followUpGet, {
            unreadCount: 2,
            unreadCountComplete: true,
        });
        await waitForConfirmed(2);
        expect(events.map((event) => event.kind)).toEqual(["read", "read"]);
    });

    it("recupera em reconexão, online, focus e visibilitychange com coalescing e cleanup", async () => {
        const originalHidden = Object.getOwnPropertyDescriptor(
            document,
            "hidden",
        );
        const setHidden = (value: boolean) => {
            Object.defineProperty(document, "hidden", {
                configurable: true,
                get: () => value,
            });
        };
        try {
            const reconnectGet = deferred<ActivityUnreadCountPayload>();
            const followUpGet = deferred<ActivityUnreadCountPayload>();
            service.getActivityUnreadCount
                .mockResolvedValueOnce({
                    unreadCount: 3,
                    unreadCountComplete: true,
                })
                .mockImplementationOnce(() => reconnectGet.promise)
                .mockImplementationOnce(() => followUpGet.promise);
            const socket = createFakeSocket();
            const view = renderProvider({ socket, connected: true });
            await waitForConfirmed(3);

            view.rerenderProvider({ connected: false });
            view.rerenderProvider({ connected: true });
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

            act(() => {
                window.dispatchEvent(new Event("online"));
                window.dispatchEvent(new Event("focus"));
                document.dispatchEvent(new Event("visibilitychange"));
            });
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(2);

            await resolveDeferred(reconnectGet, {
                unreadCount: 8,
                unreadCountComplete: true,
            });
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
            expect(latest.unreadCount).toBe(3);

            await resolveDeferred(followUpGet, {
                unreadCount: 4,
                unreadCountComplete: true,
            });
            await waitForConfirmed(4);

            setHidden(true);
            act(() => {
                document.dispatchEvent(new Event("visibilitychange"));
            });
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
            setHidden(false);

            view.unmount();
            act(() => {
                window.dispatchEvent(new Event("online"));
                window.dispatchEvent(new Event("focus"));
                document.dispatchEvent(new Event("visibilitychange"));
            });
            expect(service.getActivityUnreadCount).toHaveBeenCalledTimes(3);
        } finally {
            if (originalHidden) {
                Object.defineProperty(document, "hidden", originalHidden);
            } else {
                Reflect.deleteProperty(document, "hidden");
            }
        }
    });
});
