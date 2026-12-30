import { useEffect, useMemo, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import { RoomsProvider } from "../../providers/RoomsProvider";
import { useRooms } from "../../hooks/useRooms";
import api from "../../services/api";
import { getCacheEntry } from "../../lib/dataCache";
import { AuthContext, type AuthContextType } from "../../contexts/AuthContext";
import type { RoomsContextType } from "../../contexts/RoomsContext";
import type { RoomsCachePayload } from "../../features/chat/conversation/types";
import type {
    ConversationMessageEvent,
    ConversationPreferencesPayload,
    ConversationRemovedEvent,
    ConversationStatePayload,
    Room,
} from "../../types";

const socketHandlers = new Map<
    string,
    Set<(...args: unknown[]) => void>
>();

const socket = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        const handlers = socketHandlers.get(event) ?? new Set();
        handlers.add(handler);
        socketHandlers.set(event, handlers);
    }),
    off: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        const handlers = socketHandlers.get(event);
        if (!handlers) return;
        handlers.delete(handler);
        if (handlers.size === 0) socketHandlers.delete(event);
    }),
    emit: vi.fn(),
    connected: true,
};

let connectedFlag = true;

vi.mock("../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ socket, connected: connectedFlag }),
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;
const apiPostMock = api.post as unknown as ReturnType<typeof vi.fn>;
const apiPatchMock = api.patch as unknown as ReturnType<typeof vi.fn>;
const apiDeleteMock = api.delete as unknown as ReturnType<typeof vi.fn>;

const USER_A = { _id: "user-a", name: "User A" };
const USER_B = { _id: "user-b", name: "User B" };

function AuthHarness({
    user,
    children,
}: {
    user: { _id: string; name: string } | null;
    children: ReactNode;
}) {
    const value = useMemo<AuthContextType>(
        () =>
            ({
                user: user as unknown as AuthContextType["user"],
                token: user ? "token" : null,
                login: vi.fn(),
                register: vi.fn(),
                updateUser: vi.fn(),
                refreshUser: vi.fn(),
                setMessageQuota: vi.fn(),
                logout: vi.fn(),
                loading: false,
            }) as AuthContextType,
        [user],
    );

    return (
        <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    );
}

let captured!: RoomsContextType;

function ContextCapture() {
    const context = useRooms();
    useEffect(() => {
        captured = context;
    });
    return null;
}

function renderRooms(user = USER_A) {
    return render(
        <AuthHarness user={user}>
            <RoomsProvider>
                <ContextCapture />
            </RoomsProvider>
        </AuthHarness>,
    );
}

function rerenderRooms(
    view: ReturnType<typeof render>,
    user = USER_A,
) {
    view.rerender(
        <AuthHarness user={user}>
            <RoomsProvider>
                <ContextCapture />
            </RoomsProvider>
        </AuthHarness>,
    );
}

function makePreferences(
    overrides: Partial<ConversationPreferencesPayload> = {},
): ConversationPreferencesPayload {
    return {
        pinned: false,
        muted: false,
        archived: false,
        markedUnread: false,
        ...overrides,
    };
}

function makeRoom(
    overrides: Partial<Omit<Room, "preferences">> & {
        preferences?: Partial<ConversationPreferencesPayload>;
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
        preferences: makePreferences(preferences),
        revision: rest.revision ?? 1,
        unreadCount: rest.unreadCount ?? 0,
        mentionUnreadCount: rest.mentionUnreadCount ?? 0,
    } as Room;
}

function makeState(
    roomId = "r1",
    overrides: {
        preferences?: Partial<ConversationPreferencesPayload>;
        unreadCount?: number;
        mentionUnreadCount?: number;
        revision?: number;
    } = {},
): ConversationStatePayload {
    return {
        roomId,
        preferences: makePreferences(overrides.preferences),
        unreadCount: overrides.unreadCount ?? 0,
        mentionUnreadCount: overrides.mentionUnreadCount ?? 0,
        revision: overrides.revision ?? 1,
    };
}

function makeMessage(
    overrides: Partial<ConversationMessageEvent> = {},
): ConversationMessageEvent {
    return {
        roomId: "r1",
        messageId: "m1",
        sender: { _id: "outro", name: "Outro", avatar: "" },
        preview: "nova",
        createdAt: "2026-01-02T00:00:00.000Z",
        mentionedUserIds: [],
        ...overrides,
    };
}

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

function emitSocket(event: string, payload?: unknown) {
    act(() => {
        for (const handler of [...(socketHandlers.get(event) ?? [])]) {
            handler(payload);
        }
    });
}

function start<T>(fn: () => Promise<T>): Promise<T> {
    let promise!: Promise<T>;
    act(() => {
        promise = fn();
    });
    return promise;
}

async function resolve<T>(promise: Promise<T>): Promise<T> {
    let result!: T;
    await act(async () => {
        result = await promise;
    });
    return result;
}

async function settle(ms = 15): Promise<void> {
    await act(async () => {
        await new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
    });
}

function getRoom(roomId = "r1"): Room | undefined {
    return captured.rooms.find((room) => room._id === roomId);
}

function cachedRecords(scope = USER_A._id) {
    return getCacheEntry<RoomsCachePayload>(scope, "rooms")?.data.records;
}

async function waitForLoaded(expectedRooms = 1): Promise<void> {
    await waitFor(() => {
        expect(captured.roomsLoading).toBe(false);
        expect(captured.rooms).toHaveLength(expectedRooms);
    });
}

async function waitForGetCalls(count: number): Promise<void> {
    await waitFor(() => expect(apiGetMock).toHaveBeenCalledTimes(count));
}

describe("RoomsProvider Stage 2", () => {
    beforeEach(() => {
        socketHandlers.clear();
        socket.on.mockClear();
        socket.off.mockClear();
        socket.emit.mockClear();
        connectedFlag = true;
        apiGetMock.mockReset();
        apiPostMock.mockReset();
        apiPatchMock.mockReset();
        apiDeleteMock.mockReset();
        apiGetMock.mockResolvedValue({ data: [makeRoom()] });
        Object.defineProperty(document, "hidden", {
            configurable: true,
            value: false,
        });
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            value: "visible",
        });
    });

    describe("reconciliaÃ§Ã£o de revisÃ£o", () => {
        it("ignora evento de revisÃ£o mais antiga", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 3,
                        unreadCount: 2,
                        preferences: { pinned: true },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 0,
                    preferences: { pinned: false },
                }),
            );

            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
            });
            expect(getRoom()?.preferences?.pinned).toBe(true);
        });

        it("trata revisÃ£o igual como duplicata sem alterar estado", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 3,
                        unreadCount: 2,
                        preferences: { muted: true },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 3,
                    unreadCount: 0,
                    preferences: { muted: false, pinned: true },
                }),
            );

            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
            });
            expect(getRoom()?.preferences?.muted).toBe(true);
            expect(getRoom()?.preferences?.pinned).toBe(false);
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(1);
        });

        it("aplica revisÃ£o mais nova", async () => {
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 5,
                    mentionUnreadCount: 1,
                    preferences: { archived: true },
                }),
            );

            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 5,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.archived).toBe(true);
        });

        it("agenda um Ãºnico GET coalescido em saltos de revisÃ£o", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [makeRoom({ revision: 1 })],
            });
            apiGetMock.mockResolvedValue({
                data: [makeRoom({ revision: 5, unreadCount: 3 })],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:updated",
                makeState("r1", { revision: 4, unreadCount: 2 }),
            );
            emitSocket(
                "conversation:updated",
                makeState("r1", { revision: 5, unreadCount: 3 }),
            );

            expect(getRoom()).toMatchObject({ revision: 5, unreadCount: 3 });
            await waitForGetCalls(2);
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(2);
        });

        it("resolve corrida entre eco de socket e resposta REST uma Ãºnica vez", async () => {
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            expect(getRoom()?.preferences?.pinned).toBe(true);

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 7,
                    preferences: { pinned: true },
                }),
            );
            expect(getRoom()).toMatchObject({ revision: 2, unreadCount: 7 });
            expect(getRoom()?.preferences?.pinned).toBe(true);

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        unreadCount: 7,
                        preferences: { pinned: true },
                    }),
                });
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(true);
            expect(apiPatchMock).toHaveBeenCalledTimes(1);
            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 7,
            });
            expect(getRoom()?.preferences?.pinned).toBe(true);
        });

        it("resposta antiga de mutaÃ§Ã£o nÃ£o reverte revisÃ£o mais nova", async () => {
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 5,
                    unreadCount: 1,
                    preferences: { muted: true },
                }),
            );

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        unreadCount: 0,
                        preferences: { pinned: true },
                    }),
                });
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(true);
            expect(getRoom()).toMatchObject({
                revision: 5,
                unreadCount: 1,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: false,
                muted: true,
            });
        });

        it("mantÃ©m projeÃ§Ã£o otimista pendente sobre atualizaÃ§Ã£o confirmada", async () => {
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 4,
                    preferences: { muted: true },
                }),
            );

            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 4,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
            });

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 3,
                        unreadCount: 4,
                        preferences: { pinned: true, muted: true },
                    }),
                });
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(true);
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
            });
        });
    });

    describe("reconciliaÃ§Ã£o de snapshot", () => {
        it("descarta respostas antigas de GETs concorrentes pela sequÃªncia", async () => {
            renderRooms();
            await waitForLoaded();

            const first = deferred<{ data: Room[] }>();
            const second = deferred<{ data: Room[] }>();
            apiGetMock
                .mockReturnValueOnce(first.promise)
                .mockReturnValueOnce(second.promise);

            let firstLoad!: Promise<Room[] | null>;
            let secondLoad!: Promise<Room[] | null>;
            act(() => {
                firstLoad = captured.loadRooms();
                secondLoad = captured.loadRooms();
            });

            await act(async () => {
                second.resolve({
                    data: [makeRoom({ name: "SequÃªncia atual", revision: 2 })],
                });
            });
            await resolve(secondLoad);

            await act(async () => {
                first.resolve({
                    data: [
                        makeRoom({ name: "SequÃªncia antiga", revision: 9 }),
                    ],
                });
            });
            await resolve(firstLoad);

            expect(getRoom()?.name).toBe("SequÃªncia atual");
            expect(getRoom()?.revision).toBe(2);
        });

        it("reconcilia inclusÃ£o e remoÃ§Ã£o de membros", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({ _id: "r1", name: "Um" }),
                    makeRoom({ _id: "r2", name: "Dois" }),
                ],
            });
            renderRooms();
            await waitForLoaded(2);

            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({ _id: "r2", name: "Dois atualizado", revision: 2 }),
                    makeRoom({ _id: "r3", name: "TrÃªs" }),
                ],
            });

            await act(async () => {
                await captured.loadRooms();
            });

            expect(captured.rooms.map((room) => room._id).sort()).toEqual([
                "r2",
                "r3",
            ]);
            expect(getRoom("r2")?.name).toBe("Dois atualizado");
            expect(getRoom("r1")).toBeUndefined();
        });

        it("descarta snapshot antigo apÃ³s remoÃ§Ã£o e agenda GET fresco", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({ _id: "r1" }),
                    makeRoom({ _id: "r2" }),
                ],
            });
            renderRooms();
            await waitForLoaded(2);

            const stale = deferred<{ data: Room[] }>();
            apiGetMock
                .mockReturnValueOnce(stale.promise)
                .mockResolvedValueOnce({
                    data: [makeRoom({ _id: "r2" })],
                });

            let staleLoad!: Promise<Room[] | null>;
            act(() => {
                staleLoad = captured.loadRooms();
            });

            emitSocket("conversation:removed", {
                roomId: "r1",
                reason: "left",
            } satisfies ConversationRemovedEvent);
            expect(captured.rooms.map((room) => room._id)).toEqual(["r2"]);

            await act(async () => {
                stale.resolve({
                    data: [
                        makeRoom({ _id: "r1" }),
                        makeRoom({ _id: "r2" }),
                    ],
                });
            });
            await resolve(staleLoad);
            await waitForGetCalls(3);
            await settle();

            expect(captured.rooms.map((room) => room._id)).toEqual(["r2"]);
            expect(apiGetMock).toHaveBeenCalledTimes(3);
        });

        it("em revisÃ£o igual atualiza contagens mas preserva preferÃªncias da revisÃ£o", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { pinned: true, markedUnread: true },
                    }),
                ],
            });
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 0,
                        mentionUnreadCount: 0,
                        preferences: { pinned: true, markedUnread: true },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            await act(async () => {
                await captured.loadRooms();
            });

            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 0,
                mentionUnreadCount: 0,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                markedUnread: true,
            });
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(2);
        });

        it("preserva preferÃªncia de revisÃ£o e evita loop quando snapshot igual conflita", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { markedUnread: true },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 0,
                        mentionUnreadCount: 0,
                        preferences: { markedUnread: false },
                    }),
                ],
            });

            await act(async () => {
                await captured.loadRooms();
            });

            expect(getRoom()?.preferences?.markedUnread).toBe(true);
            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 0,
                mentionUnreadCount: 0,
            });

            await waitForGetCalls(3);
            await settle(30);
            expect(apiGetMock).toHaveBeenCalledTimes(3);
        });

        it("ignora snapshot de revisÃ£o menor e refaz o GET", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 3,
                        name: "Atual",
                        unreadCount: 2,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            apiGetMock
                .mockResolvedValueOnce({
                    data: [
                        makeRoom({
                            revision: 2,
                            name: "Antiga",
                            unreadCount: 0,
                        }),
                    ],
                })
                .mockResolvedValueOnce({
                    data: [
                        makeRoom({
                            revision: 3,
                            name: "Reparada",
                            unreadCount: 2,
                        }),
                    ],
                });

            await act(async () => {
                await captured.loadRooms();
            });

            await waitForGetCalls(3);
            await waitFor(() => {
                expect(getRoom()?.name).toBe("Reparada");
            });
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
            });
        });

        it("aplica snapshot com revisÃ£o maior", async () => {
            renderRooms();
            await waitForLoaded();

            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 4,
                        name: "Nova revisÃ£o",
                        unreadCount: 3,
                        mentionUnreadCount: 1,
                        preferences: { muted: true },
                    }),
                ],
            });

            await act(async () => {
                await captured.loadRooms();
            });

            expect(getRoom()).toMatchObject({
                revision: 4,
                name: "Nova revisÃ£o",
                unreadCount: 3,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.muted).toBe(true);
        });

        it("impede snapshot em andamento de sobrescrever delta de mensagem mais novo", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 1,
                        lastMessageAt: "2026-01-01T00:00:00.000Z",
                        lastMessagePreview: "inicial",
                        unreadCount: 0,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            const snapshot = deferred<{ data: Room[] }>();
            apiGetMock.mockReturnValueOnce(snapshot.promise);
            let load!: Promise<Room[] | null>;
            act(() => {
                load = captured.loadRooms();
            });

            emitSocket(
                "conversation:message",
                makeMessage({
                    messageId: "m-new",
                    createdAt: "2026-02-01T00:00:00.000Z",
                    preview: "mensagem nova",
                }),
            );
            expect(getRoom()).toMatchObject({
                unreadCount: 1,
                lastMessagePreview: "mensagem nova",
                lastMessageAt: "2026-02-01T00:00:00.000Z",
            });

            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 1,
                        name: "Nome do snapshot",
                        lastMessageAt: "2026-02-01T00:00:00.000Z",
                        lastMessagePreview: "mensagem nova",
                        unreadCount: 1,
                    }),
                ],
            });

            await act(async () => {
                snapshot.resolve({
                    data: [
                        makeRoom({
                            revision: 1,
                            name: "Nome do snapshot",
                            lastMessageAt: "2026-01-01T00:00:00.000Z",
                            lastMessagePreview: "inicial",
                            unreadCount: 0,
                        }),
                    ],
                });
            });
            await resolve(load);

            expect(getRoom()).toMatchObject({
                name: "Nome do snapshot",
                unreadCount: 1,
                lastMessagePreview: "mensagem nova",
                lastMessageAt: "2026-02-01T00:00:00.000Z",
            });
            await waitForGetCalls(3);
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(3);
        });

        it("preserva operações pendentes ao reconciliar um snapshot da mesma sala", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        preferences: { pinned: false, muted: false },
                    }),
                ],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            expect(getRoom()?.preferences?.pinned).toBe(true);

            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 5,
                        preferences: { pinned: false, muted: true },
                    }),
                ],
            });
            await act(async () => {
                await captured.loadRooms();
            });

            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 5,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
            });
            expect(apiPatchMock).toHaveBeenCalledTimes(1);

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 3,
                        unreadCount: 5,
                        preferences: { pinned: true, muted: true },
                    }),
                });
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(true);
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 5,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
            });
        });

        it("cancela fila e ignora resposta atrasada quando snapshot remove a sala", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({ _id: "r1" }),
                    makeRoom({ _id: "r2" }),
                ],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded(2);

            const first = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            const second = start(() => captured.markRoomUnread("r1"));
            expect(apiPatchMock).toHaveBeenCalledTimes(1);

            apiGetMock.mockResolvedValueOnce({
                data: [makeRoom({ _id: "r2", revision: 2 })],
            });
            await act(async () => {
                await captured.loadRooms();
            });

            expect(await resolve(first)).toMatchObject({
                ok: false,
                cancelled: true,
            });
            expect(await resolve(second)).toMatchObject({
                ok: false,
                cancelled: true,
            });
            expect(captured.rooms.map((room) => room._id)).toEqual(["r2"]);

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 9,
                        preferences: { pinned: true },
                    }),
                });
            });
            await settle();

            expect(captured.rooms.map((room) => room._id)).toEqual(["r2"]);
            expect(apiPatchMock).toHaveBeenCalledTimes(1);
            expect(cachedRecords()?.map((record) => record.roomId)).toEqual([
                "r2",
            ]);
        });

        it("preserva estado e cache em falha de GET em background", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 2,
                        preferences: { pinned: true },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();
            const cacheBefore = getCacheEntry<RoomsCachePayload>(
                USER_A._id,
                "rooms",
            );

            apiGetMock.mockRejectedValueOnce(new Error("network"));
            act(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await waitForGetCalls(2);
            await settle();

            expect(captured.roomsError).toBeNull();
            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 2,
            });
            expect(
                getCacheEntry<RoomsCachePayload>(USER_A._id, "rooms"),
            ).toBe(cacheBefore);

            apiGetMock.mockResolvedValueOnce({
                data: [makeRoom(), { _id: "broken" }],
            });
            act(() => {
                window.dispatchEvent(new Event("online"));
            });
            await waitForGetCalls(3);
            await settle();

            expect(captured.roomsError).toBeNull();
            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 2,
            });
            expect(
                getCacheEntry<RoomsCachePayload>(USER_A._id, "rooms"),
            ).toBe(cacheBefore);
        });
    });

    describe("fila de mutaÃ§Ãµes", () => {
        it("executa mutaÃ§Ãµes da mesma sala em ordem com projeÃ§Ã£o rÃ¡pida correta", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                    }),
                ],
            });
            const pin = deferred<{ data: ConversationStatePayload }>();
            const mute = deferred<{ data: ConversationStatePayload }>();
            const archive = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock
                .mockReturnValueOnce(pin.promise)
                .mockReturnValueOnce(mute.promise)
                .mockReturnValueOnce(archive.promise);
            renderRooms();
            await waitForLoaded();

            const pinOp = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            const muteOp = start(() =>
                captured.setRoomPreferences("r1", { muted: true }),
            );
            const archiveOp = start(() =>
                captured.setRoomPreferences("r1", { archived: true }),
            );

            expect(apiPatchMock).toHaveBeenCalledTimes(1);
            expect(apiPatchMock).toHaveBeenNthCalledWith(
                1,
                "/rooms/r1/preferences",
                { pinned: true },
            );
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
                archived: true,
            });
            expect(getRoom()).toMatchObject({
                unreadCount: 2,
                mentionUnreadCount: 1,
            });

            await act(async () => {
                pin.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { pinned: true },
                    }),
                });
            });
            await resolve(pinOp);
            expect(apiPatchMock).toHaveBeenCalledTimes(2);
            expect(apiPatchMock).toHaveBeenNthCalledWith(
                2,
                "/rooms/r1/preferences",
                { muted: true },
            );

            await act(async () => {
                mute.resolve({
                    data: makeState("r1", {
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { pinned: true, muted: true },
                    }),
                });
            });
            await resolve(muteOp);
            expect(apiPatchMock).toHaveBeenCalledTimes(3);
            expect(apiPatchMock).toHaveBeenNthCalledWith(
                3,
                "/rooms/r1/preferences",
                { archived: true },
            );

            await act(async () => {
                archive.resolve({
                    data: makeState("r1", {
                        revision: 4,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: {
                            pinned: true,
                            muted: true,
                            archived: true,
                        },
                    }),
                });
            });
            const archiveResult = await resolve(archiveOp);

            expect(archiveResult.ok).toBe(true);
            expect(getRoom()).toMatchObject({
                revision: 4,
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
                archived: true,
            });
        });

        it("executa mutaÃ§Ãµes de salas diferentes em paralelo", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({ _id: "r1" }),
                    makeRoom({ _id: "r2" }),
                ],
            });
            const first = deferred<{ data: ConversationStatePayload }>();
            const second = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock
                .mockReturnValueOnce(first.promise)
                .mockReturnValueOnce(second.promise);
            renderRooms();
            await waitForLoaded(2);

            const r1 = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            const r2 = start(() =>
                captured.setRoomPreferences("r2", { muted: true }),
            );

            expect(apiPatchMock).toHaveBeenCalledTimes(2);
            expect(apiPatchMock).toHaveBeenCalledWith(
                "/rooms/r1/preferences",
                { pinned: true },
            );
            expect(apiPatchMock).toHaveBeenCalledWith(
                "/rooms/r2/preferences",
                { muted: true },
            );

            await act(async () => {
                first.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        preferences: { pinned: true },
                    }),
                });
                second.resolve({
                    data: makeState("r2", {
                        revision: 2,
                        preferences: { muted: true },
                    }),
                });
            });
            await resolve(r1);
            await resolve(r2);

            expect(getRoom("r1")?.preferences?.pinned).toBe(true);
            expect(getRoom("r2")?.preferences?.muted).toBe(true);
        });

        it("falha remove sÃ³ a operaÃ§Ã£o falha, continua a fila e nÃ£o tenta de novo", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        preferences: { pinned: false, muted: false },
                    }),
                ],
            });
            const pin = deferred<{ data: ConversationStatePayload }>();
            const mute = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock
                .mockReturnValueOnce(pin.promise)
                .mockReturnValueOnce(mute.promise);
            renderRooms();
            await waitForLoaded();

            const pinOp = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            const muteOp = start(() =>
                captured.setRoomPreferences("r1", { muted: true }),
            );

            await act(async () => {
                pin.reject(new Error("falha"));
            });
            const pinResult = await resolve(pinOp);

            expect(pinResult.ok).toBe(false);
            expect(getRoom()?.preferences).toMatchObject({
                pinned: false,
                muted: true,
            });
            expect(getRoom()?.unreadCount).toBe(2);
            await waitFor(() => expect(apiPatchMock).toHaveBeenCalledTimes(2));

            await act(async () => {
                mute.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        unreadCount: 2,
                        preferences: { muted: true },
                    }),
                });
            });
            const muteResult = await resolve(muteOp);
            await settle();

            expect(muteResult.ok).toBe(true);
            expect(apiPatchMock).toHaveBeenCalledTimes(2);
            expect(getRoom()?.preferences).toMatchObject({
                pinned: false,
                muted: true,
            });
        });

        it("rollback usa estado confirmado atual, nÃ£o snapshot do clique", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        preferences: { pinned: false, muted: false },
                    }),
                ],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 5,
                    preferences: { pinned: false, muted: true },
                }),
            );
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
            });

            await act(async () => {
                patch.reject(new Error("falha"));
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(false);
            expect(getRoom()).toMatchObject({
                revision: 2,
                unreadCount: 5,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: false,
                muted: true,
            });
        });

        it("remoÃ§Ã£o cancela fila e ignora resultado atrasado", async () => {
            apiGetMock.mockResolvedValue({
                data: [makeRoom({ _id: "r1" })],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const first = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            const second = start(() =>
                captured.setRoomPreferences("r1", { muted: true }),
            );

            emitSocket("conversation:removed", {
                roomId: "r1",
                reason: "removed",
            } satisfies ConversationRemovedEvent);

            const firstResult = await resolve(first);
            const secondResult = await resolve(second);
            expect(firstResult).toMatchObject({
                ok: false,
                cancelled: true,
            });
            expect(secondResult).toMatchObject({
                ok: false,
                cancelled: true,
            });
            expect(captured.rooms).toHaveLength(0);

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 9,
                        preferences: { pinned: true },
                    }),
                });
            });
            await settle();

            expect(captured.rooms).toHaveLength(0);
            expect(apiPatchMock).toHaveBeenCalledTimes(1);
        });

        it("troca de autenticaÃ§Ã£o limpa fila e ignora mutaÃ§Ã£o atrasada", async () => {
            apiGetMock.mockResolvedValueOnce({
                data: [makeRoom({ _id: "r-a", name: "Sala A" })],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            const view = renderRooms(USER_A);
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r-a", { pinned: true }),
            );

            apiGetMock.mockResolvedValueOnce({
                data: [makeRoom({ _id: "r-b", name: "Sala B" })],
            });
            rerenderRooms(view, USER_B);
            await waitFor(() => {
                expect(captured.rooms.map((room) => room._id)).toEqual([
                    "r-b",
                ]);
            });

            const result = await resolve(operation);
            expect(result).toMatchObject({ ok: false, cancelled: true });

            await act(async () => {
                patch.resolve({
                    data: makeState("r-a", {
                        revision: 5,
                        preferences: { pinned: true },
                    }),
                });
            });
            await settle();

            expect(captured.rooms.map((room) => room._id)).toEqual(["r-b"]);
            expect(cachedRecords(USER_B._id)?.map((r) => r.roomId)).toEqual([
                "r-b",
            ]);
            expect(cachedRecords(USER_A._id)?.map((r) => r.roomId)).toEqual([
                "r-a",
            ]);
        });

        it("nÃ£o persiste projeÃ§Ã£o otimista pendente no cache", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        preferences: { pinned: false },
                    }),
                ],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            expect(getRoom()?.preferences?.pinned).toBe(true);
            expect(cachedRecords()?.[0].confirmed.preferences.pinned).toBe(
                false,
            );
            expect(
                getCacheEntry<RoomsCachePayload>(USER_A._id, "rooms")?.data,
            ).not.toHaveProperty("pending");

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        preferences: { pinned: true },
                    }),
                });
            });
            await resolve(operation);

            expect(cachedRecords()?.[0]).toMatchObject({
                confirmed: {
                    revision: 2,
                    preferences: { pinned: true },
                },
            });
        });
    });

    describe("mensagens e eventos legados", () => {
        it("atualiza preview e timestamp e nÃ£o retrocede com mensagem antiga", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        lastMessageAt: "2026-01-05T00:00:00.000Z",
                        lastMessagePreview: "Atual",
                        unreadCount: 0,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:message",
                makeMessage({
                    messageId: "m-new",
                    createdAt: "2026-01-06T00:00:00.000Z",
                    preview: "Nova",
                }),
            );
            expect(getRoom()).toMatchObject({
                lastMessageAt: "2026-01-06T00:00:00.000Z",
                lastMessagePreview: "Nova",
                unreadCount: 1,
            });

            emitSocket(
                "conversation:message",
                makeMessage({
                    messageId: "m-old",
                    createdAt: "2026-01-01T00:00:00.000Z",
                    preview: "Velha",
                }),
            );
            expect(getRoom()).toMatchObject({
                lastMessageAt: "2026-01-06T00:00:00.000Z",
                lastMessagePreview: "Nova",
                unreadCount: 2,
            });
        });

        it("nÃ£o incrementa unread para mensagem prÃ³pria", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        unreadCount: 2,
                        mentionUnreadCount: 0,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:message",
                makeMessage({
                    sender: { _id: USER_A._id, name: "User A", avatar: "" },
                    mentionedUserIds: [USER_A._id],
                    preview: "minha",
                }),
            );

            expect(getRoom()).toMatchObject({
                lastMessagePreview: "minha",
                unreadCount: 2,
                mentionUnreadCount: 0,
            });
        });

        it("nÃ£o incrementa unread nem menÃ§Ã£o na sala ativa", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        unreadCount: 2,
                        mentionUnreadCount: 0,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();
            act(() => {
                captured.setActiveRoom("r1");
            });

            emitSocket(
                "conversation:message",
                makeMessage({
                    mentionedUserIds: [USER_A._id],
                    preview: "ativa",
                }),
            );

            expect(getRoom()).toMatchObject({
                lastMessagePreview: "ativa",
                unreadCount: 2,
                mentionUnreadCount: 0,
            });
        });

        it("incrementa menÃ§Ã£o uma vez e ignora messageId duplicado", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        unreadCount: 2,
                        mentionUnreadCount: 0,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            const event = makeMessage({
                messageId: "m-mention",
                mentionedUserIds: [USER_A._id],
                preview: "mencao",
            });
            emitSocket("conversation:message", event);
            emitSocket("conversation:message", event);
            emitSocket(
                "conversation:message",
                makeMessage({
                    messageId: "m-mention",
                    mentionedUserIds: [USER_A._id],
                    preview: "duplicada",
                }),
            );

            expect(getRoom()).toMatchObject({
                lastMessagePreview: "mencao",
                unreadCount: 3,
                mentionUnreadCount: 1,
            });
        });

        it("mantÃ©m arquivamento e atualiza preview/unread em sala muda", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        unreadCount: 2,
                        preferences: {
                            archived: true,
                            muted: true,
                        },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:message",
                makeMessage({ preview: "silenciosa" }),
            );

            expect(getRoom()).toMatchObject({
                lastMessagePreview: "silenciosa",
                unreadCount: 3,
            });
            expect(getRoom()?.preferences).toMatchObject({
                archived: true,
                muted: true,
            });
            expect(captured.sections.archived).toHaveLength(1);
        });

        it("evento de sala desconhecida agenda GET sem fabricar a sala", async () => {
            renderRooms();
            await waitForLoaded();

            const fetch = deferred<{ data: Room[] }>();
            apiGetMock.mockReturnValueOnce(fetch.promise);
            emitSocket(
                "conversation:message",
                makeMessage({
                    roomId: "r2",
                    messageId: "m-r2",
                }),
            );

            await waitForGetCalls(2);
            expect(getRoom("r2")).toBeUndefined();

            await act(async () => {
                fetch.resolve({
                    data: [
                        makeRoom({ _id: "r1" }),
                        makeRoom({
                            _id: "r2",
                            name: "Sala 2",
                            unreadCount: 1,
                        }),
                    ],
                });
            });
            await waitFor(() => expect(getRoom("r2")).toBeDefined());
            expect(captured.rooms).toHaveLength(2);
            expect(getRoom("r2")).toMatchObject({ unreadCount: 1 });
        });

        it("eventos legados message e mention:new nÃ£o contam em dobro", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        unreadCount: 2,
                        mentionUnreadCount: 0,
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket("message", {
                room: "r1",
                type: "text",
                sender: { _id: "outro" },
            });
            emitSocket("mention:new", {
                messageId: "m1",
                roomId: "r1",
                sender: { _id: "outro", name: "Outro" },
                content: "oi",
                createdAt: "2026-01-02T00:00:00.000Z",
            });

            expect(getRoom()).toMatchObject({
                unreadCount: 2,
                mentionUnreadCount: 0,
            });
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(1);

            emitSocket(
                "conversation:message",
                makeMessage({
                    messageId: "m1",
                    mentionedUserIds: [USER_A._id],
                }),
            );
            expect(getRoom()).toMatchObject({
                unreadCount: 3,
                mentionUnreadCount: 1,
            });
        });

        it("room_updated preserva o estado normalizado da conversa", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        name: "Antes",
                        preferences: { pinned: true, muted: true },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket("room_updated", {
                _id: "r1",
                name: "Depois",
                description: "desc",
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
            });

            expect(getRoom()?.name).toBe("Depois");
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                muted: true,
                archived: false,
            });
        });

        it("room_deleted e conversation:removed sÃ£o idempotentes e nÃ£o ressuscitam", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({ _id: "r1" }),
                    makeRoom({ _id: "r2" }),
                ],
            });
            renderRooms();
            await waitForLoaded(2);

            const removed: ConversationRemovedEvent = {
                roomId: "r1",
                reason: "deleted",
            };
            emitSocket("conversation:removed", removed);
            emitSocket("conversation:removed", removed);
            emitSocket("room_deleted", "r1");
            expect(captured.rooms.map((room) => room._id)).toEqual(["r2"]);

            apiGetMock.mockResolvedValueOnce({
                data: [makeRoom({ _id: "r2" })],
            });
            emitSocket(
                "conversation:updated",
                makeState("r1", { revision: 10 }),
            );
            await waitForGetCalls(2);
            await settle();
            expect(captured.rooms.map((room) => room._id)).toEqual(["r2"]);
        });
    });

    describe("ciclo de refetch e autenticaÃ§Ã£o", () => {
        it("preserva skip de primeira conexÃ£o e refaz GET ao reconectar", async () => {
            const view = renderRooms();
            await waitForLoaded();
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(1);

            connectedFlag = false;
            rerenderRooms(view);
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(1);

            connectedFlag = true;
            rerenderRooms(view);
            await waitForGetCalls(2);
        });

        it("refaz GET em online, focus e visibilitychange visÃ­vel", async () => {
            renderRooms();
            await waitForLoaded();

            act(() => {
                window.dispatchEvent(new Event("online"));
            });
            await waitForGetCalls(2);

            act(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await waitForGetCalls(3);

            Object.defineProperty(document, "hidden", {
                configurable: true,
                value: true,
            });
            Object.defineProperty(document, "visibilityState", {
                configurable: true,
                value: "hidden",
            });
            act(() => {
                document.dispatchEvent(new Event("visibilitychange"));
            });
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(3);

            Object.defineProperty(document, "hidden", {
                configurable: true,
                value: false,
            });
            Object.defineProperty(document, "visibilityState", {
                configurable: true,
                value: "visible",
            });
            act(() => {
                document.dispatchEvent(new Event("visibilitychange"));
            });
            await waitForGetCalls(4);
        });

        it("coalesce gatilhos simultÃ¢neos e follow-up durante GET", async () => {
            renderRooms();
            await waitForLoaded();

            act(() => {
                window.dispatchEvent(new Event("online"));
                window.dispatchEvent(new Event("focus"));
                document.dispatchEvent(new Event("visibilitychange"));
            });
            await waitForGetCalls(2);
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(2);

            const inFlight = deferred<{ data: Room[] }>();
            apiGetMock.mockReturnValueOnce(inFlight.promise);
            act(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await waitForGetCalls(3);

            act(() => {
                window.dispatchEvent(new Event("online"));
                window.dispatchEvent(new Event("focus"));
                document.dispatchEvent(new Event("visibilitychange"));
            });
            await act(async () => {
                inFlight.resolve({ data: [makeRoom()] });
            });
            await waitForGetCalls(4);
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(4);
        });

        it("nÃ£o refaz GET em mudanÃ§a de sala ativa", async () => {
            renderRooms();
            await waitForLoaded();

            act(() => {
                captured.setActiveRoom("r1");
                captured.setActiveRoom(null);
            });
            await settle();
            expect(apiGetMock).toHaveBeenCalledTimes(1);
        });

        it("GET atrasado do usuÃ¡rio anterior nÃ£o vaza para o prÃ³ximo", async () => {
            const previousUserFetch = deferred<{ data: Room[] }>();
            const nextUserFetch = deferred<{ data: Room[] }>();
            apiGetMock
                .mockReturnValueOnce(previousUserFetch.promise)
                .mockReturnValueOnce(nextUserFetch.promise);

            const view = renderRooms(USER_A);
            expect(apiGetMock).toHaveBeenCalledTimes(1);

            rerenderRooms(view, USER_B);
            await waitForGetCalls(2);
            await act(async () => {
                nextUserFetch.resolve({
                    data: [makeRoom({ _id: "r-b", name: "Sala B" })],
                });
            });
            await waitFor(() => {
                expect(captured.rooms.map((room) => room._id)).toEqual([
                    "r-b",
                ]);
            });

            await act(async () => {
                previousUserFetch.resolve({
                    data: [makeRoom({ _id: "r-a", name: "Sala A" })],
                });
            });
            await settle();

            expect(captured.rooms.map((room) => room._id)).toEqual(["r-b"]);
            expect(cachedRecords(USER_A._id)).toBeUndefined();
            expect(cachedRecords(USER_B._id)?.map((r) => r.roomId)).toEqual([
                "r-b",
            ]);
        });

        it("desmontagem remove listeners e invalida GET atrasado", async () => {
            const fetch = deferred<{ data: Room[] }>();
            apiGetMock.mockReturnValueOnce(fetch.promise);
            const view = renderRooms();
            await waitFor(() => {
                expect(socket.on).toHaveBeenCalledWith(
                    "conversation:updated",
                    expect.any(Function),
                );
                expect(socket.on).toHaveBeenCalledWith(
                    "conversation:message",
                    expect.any(Function),
                );
                expect(socket.on).toHaveBeenCalledWith(
                    "conversation:removed",
                    expect.any(Function),
                );
            });

            view.unmount();
            expect(socketHandlers.size).toBe(0);

            await act(async () => {
                fetch.resolve({ data: [makeRoom()] });
                await Promise.resolve();
            });
            await settle();
            expect(getCacheEntry(USER_A._id, "rooms")).toBeUndefined();
        });

        it("desmontagem cancela fila e ignora mutaÃ§Ã£o atrasada", async () => {
            apiGetMock.mockResolvedValue({
                data: [makeRoom({ _id: "r1" })],
            });
            const patch = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock.mockReturnValueOnce(patch.promise);
            const view = renderRooms();
            await waitForLoaded();
            const cacheBefore = getCacheEntry<RoomsCachePayload>(
                USER_A._id,
                "rooms",
            );

            const operation = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );
            view.unmount();

            const result = await operation;
            expect(result).toMatchObject({ ok: false, cancelled: true });

            await act(async () => {
                patch.resolve({
                    data: makeState("r1", {
                        revision: 5,
                        preferences: { pinned: true },
                    }),
                });
                await Promise.resolve();
            });
            await settle();
            expect(
                getCacheEntry<RoomsCachePayload>(USER_A._id, "rooms"),
            ).toBe(cacheBefore);
        });
    });

    describe("semÃ¢ntica de read/unread", () => {
        it("requestRoomRead nÃ£o limpa otimisticamente e aplica resposta autoritativa", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { markedUnread: true },
                    }),
                ],
            });
            const read = deferred<{ data: ConversationStatePayload }>();
            apiPostMock.mockReturnValueOnce(read.promise);
            renderRooms();
            await waitForLoaded();
            const cacheBefore = getCacheEntry<RoomsCachePayload>(
                USER_A._id,
                "rooms",
            );

            const operation = start(() => captured.requestRoomRead("r1"));

            expect(apiPostMock).toHaveBeenCalledWith("/rooms/r1/read");
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(true);
            expect(
                getCacheEntry<RoomsCachePayload>(USER_A._id, "rooms"),
            ).toBe(cacheBefore);

            await act(async () => {
                read.resolve({
                    data: makeState("r1", {
                        revision: 4,
                        unreadCount: 0,
                        mentionUnreadCount: 0,
                        preferences: { markedUnread: false },
                    }),
                });
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(true);
            expect(getRoom()).toMatchObject({
                revision: 4,
                unreadCount: 0,
                mentionUnreadCount: 0,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(false);
            expect(cachedRecords()?.[0]).toMatchObject({
                confirmed: {
                    revision: 4,
                    unreadCount: 0,
                    mentionUnreadCount: 0,
                    preferences: { markedUnread: false },
                },
            });
        });

        it("falha de read permanece verdadeira e nÃ£o faz retry nem reparo automÃ¡tico", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { markedUnread: true },
                    }),
                ],
            });
            const read = deferred<{ data: ConversationStatePayload }>();
            apiPostMock.mockReturnValueOnce(read.promise);
            renderRooms();
            await waitForLoaded();
            const cacheBefore = getCacheEntry<RoomsCachePayload>(
                USER_A._id,
                "rooms",
            );

            const operation = start(() => captured.requestRoomRead("r1"));
            await act(async () => {
                read.reject(new Error("falha"));
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(false);
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(true);
            expect(
                getCacheEntry<RoomsCachePayload>(USER_A._id, "rooms"),
            ).toBe(cacheBefore);
            await settle();
            expect(apiPostMock).toHaveBeenCalledTimes(1);
            expect(apiGetMock).toHaveBeenCalledTimes(1);

            apiGetMock.mockResolvedValueOnce({
                data: [
                    makeRoom({
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { markedUnread: true },
                    }),
                ],
            });
            act(() => {
                window.dispatchEvent(new Event("focus"));
            });
            await waitForGetCalls(2);
            await settle();

            expect(apiPostMock).toHaveBeenCalledTimes(1);
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(true);
        });

        it("markRoomUnread preserva contagens e confirma marcador", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { markedUnread: false },
                    }),
                ],
            });
            const unread = deferred<{ data: ConversationStatePayload }>();
            apiPostMock.mockReturnValueOnce(unread.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() => captured.markRoomUnread("r1"));

            expect(apiPostMock).toHaveBeenCalledWith("/rooms/r1/unread");
            expect(getRoom()).toMatchObject({
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(true);
            expect(captured.totalUnread).toBe(2);

            await act(async () => {
                unread.resolve({
                    data: makeState("r1", {
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { markedUnread: true },
                    }),
                });
            });
            const result = await resolve(operation);

            expect(result.ok).toBe(true);
            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(true);
            expect(captured.totalUnread).toBe(2);
        });

        it("falha de markRoomUnread reverte sÃ³ o prÃ³prio intento", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 2,
                        unreadCount: 2,
                        preferences: { markedUnread: false, pinned: false },
                    }),
                ],
            });
            const unread = deferred<{ data: ConversationStatePayload }>();
            const pin = deferred<{ data: ConversationStatePayload }>();
            apiPostMock.mockReturnValueOnce(unread.promise);
            apiPatchMock.mockReturnValueOnce(pin.promise);
            renderRooms();
            await waitForLoaded();

            const unreadOp = start(() => captured.markRoomUnread("r1"));
            const pinOp = start(() =>
                captured.setRoomPreferences("r1", { pinned: true }),
            );

            expect(getRoom()?.preferences).toMatchObject({
                markedUnread: true,
                pinned: true,
            });

            await act(async () => {
                unread.reject(new Error("falha"));
            });
            const unreadResult = await resolve(unreadOp);

            expect(unreadResult.ok).toBe(false);
            expect(getRoom()?.preferences).toMatchObject({
                markedUnread: false,
                pinned: true,
            });
            expect(getRoom()).toMatchObject({
                unreadCount: 2,
            });

            await act(async () => {
                pin.resolve({
                    data: makeState("r1", {
                        revision: 3,
                        unreadCount: 2,
                        preferences: { pinned: true, markedUnread: false },
                    }),
                });
            });
            const pinResult = await resolve(pinOp);

            expect(pinResult.ok).toBe(true);
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                markedUnread: false,
            });
        });

        it("ordena preferÃªncias cross-tab pela Ãºltima revisÃ£o confirmada", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        preferences: { markedUnread: false },
                    }),
                ],
            });
            renderRooms();
            await waitForLoaded();

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 2,
                    preferences: { markedUnread: true },
                }),
            );
            expect(getRoom()?.preferences?.markedUnread).toBe(true);

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 3,
                    unreadCount: 0,
                    preferences: { markedUnread: false },
                }),
            );
            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 2,
                    unreadCount: 2,
                    preferences: { markedUnread: true },
                }),
            );

            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 0,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(false);
        });

        it("resposta atrasada de markUnread nÃ£o sobrescreve read mais nova de outra aba", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        preferences: { markedUnread: false },
                    }),
                ],
            });
            const unread = deferred<{ data: ConversationStatePayload }>();
            apiPostMock.mockReturnValueOnce(unread.promise);
            renderRooms();
            await waitForLoaded();

            const operation = start(() => captured.markRoomUnread("r1"));
            expect(getRoom()?.preferences?.markedUnread).toBe(true);

            emitSocket(
                "conversation:updated",
                makeState("r1", {
                    revision: 3,
                    unreadCount: 0,
                    preferences: { markedUnread: false },
                }),
            );

            await act(async () => {
                unread.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        unreadCount: 2,
                        preferences: { markedUnread: true },
                    }),
                });
            });
            await resolve(operation);

            expect(getRoom()).toMatchObject({
                revision: 3,
                unreadCount: 0,
            });
            expect(getRoom()?.preferences?.markedUnread).toBe(false);
        });

        it("arquivar e mutar nÃ£o alteram contagens nem disparam read", async () => {
            apiGetMock.mockResolvedValue({
                data: [
                    makeRoom({
                        revision: 1,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { pinned: true },
                    }),
                ],
            });
            const archive = deferred<{ data: ConversationStatePayload }>();
            const mute = deferred<{ data: ConversationStatePayload }>();
            apiPatchMock
                .mockReturnValueOnce(archive.promise)
                .mockReturnValueOnce(mute.promise);
            renderRooms();
            await waitForLoaded();

            const archiveOp = start(() =>
                captured.setRoomPreferences("r1", { archived: true }),
            );
            expect(getRoom()?.preferences).toMatchObject({
                pinned: true,
                archived: true,
            });
            expect(getRoom()).toMatchObject({
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(captured.sections.archived).toHaveLength(1);
            expect(apiPostMock).not.toHaveBeenCalled();

            await act(async () => {
                archive.resolve({
                    data: makeState("r1", {
                        revision: 2,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: { pinned: true, archived: true },
                    }),
                });
            });
            await resolve(archiveOp);

            const muteOp = start(() =>
                captured.setRoomPreferences("r1", { muted: true }),
            );
            expect(getRoom()?.preferences?.muted).toBe(true);
            expect(getRoom()).toMatchObject({
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(captured.totalUnread).toBe(2);

            await act(async () => {
                mute.resolve({
                    data: makeState("r1", {
                        revision: 3,
                        unreadCount: 2,
                        mentionUnreadCount: 1,
                        preferences: {
                            pinned: true,
                            archived: true,
                            muted: true,
                        },
                    }),
                });
            });
            await resolve(muteOp);

            expect(getRoom()).toMatchObject({
                unreadCount: 2,
                mentionUnreadCount: 1,
            });
            expect(captured.totalUnread).toBe(2);
            expect(apiPostMock).not.toHaveBeenCalled();
        });
    });
});
