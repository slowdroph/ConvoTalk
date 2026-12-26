import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    getOfflineUserId,
    getPendingMessages,
    queuePendingMessage,
    removePendingMessage,
    setOfflineUserId,
} from "../../lib/offlineStorage";

interface FakeStore {
    keyPath: string;
    records: Map<string, unknown>;
}

interface FakeDatabase {
    version: number;
    stores: Map<string, FakeStore>;
}

interface FakeRequest {
    result?: unknown;
    error?: unknown;
    onsuccess?: (() => void) | null;
    onerror?: (() => void) | null;
    onupgradeneeded?: (() => void) | null;
}

interface FakeTransaction {
    error: unknown;
    oncomplete: (() => void) | null;
    onerror: (() => void) | null;
    objectStore: (name: string) => {
        put: (value: Record<string, unknown>) => void;
        getAll: () => FakeRequest;
        delete: (key: string) => void;
    };
}

let databases: Map<string, FakeDatabase>;
let openShouldFail: boolean;
let transactionShouldFail: boolean;

function createFakeIndexedDB(): IDBFactory {
    return {
        open: vi.fn((name: string, version: number) => {
            const request: FakeRequest = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
                onupgradeneeded: null,
            };

            queueMicrotask(() => {
                if (openShouldFail) {
                    request.error = new Error("open failed");
                    request.onerror?.();
                    return;
                }

                let info = databases.get(name);
                const needsUpgrade = !info || info.version < version;
                if (!info) {
                    info = { version, stores: new Map() };
                    databases.set(name, info);
                }
                const databaseInfo = info;

                const db = {
                    objectStoreNames: {
                        contains: (storeName: string) =>
                            databaseInfo.stores.has(storeName),
                    },
                    createObjectStore: (
                        storeName: string,
                        options?: IDBObjectStoreParameters,
                    ) => {
                        databaseInfo.stores.set(storeName, {
                            keyPath: String(options?.keyPath ?? "id"),
                            records: new Map(),
                        });
                        return {};
                    },
                    transaction: (storeName: string) => {
                        const store = databaseInfo.stores.get(storeName);
                        if (!store) throw new Error("store not found");

                        let completeScheduled = false;
                        let tx: FakeTransaction | null = null;
                        const scheduleComplete = () => {
                            if (completeScheduled) return;
                            completeScheduled = true;
                            queueMicrotask(() => {
                                if (transactionShouldFail) {
                                    tx!.error = new Error("tx failed");
                                    tx!.onerror?.();
                                    return;
                                }
                                tx!.oncomplete?.();
                            });
                        };

                        tx = {
                            error: null,
                            oncomplete: null,
                            onerror: null,
                            objectStore: () => ({
                                put: (value: Record<string, unknown>) => {
                                    store.records.set(
                                        String(value[store.keyPath]),
                                        value,
                                    );
                                    scheduleComplete();
                                },
                                getAll: () => {
                                    const getRequest: FakeRequest = {
                                        result: [],
                                        error: null,
                                        onsuccess: null,
                                        onerror: null,
                                    };
                                    queueMicrotask(() => {
                                        if (transactionShouldFail) {
                                            getRequest.error = new Error(
                                                "tx failed",
                                            );
                                            getRequest.onerror?.();
                                            return;
                                        }
                                        getRequest.result = Array.from(
                                            store.records.values(),
                                        );
                                        getRequest.onsuccess?.();
                                    });
                                    return getRequest;
                                },
                                delete: (key: string) => {
                                    store.records.delete(String(key));
                                    scheduleComplete();
                                },
                            }),
                        };
                        return tx;
                    },
                    close: vi.fn(),
                };

                request.result = db;
                if (needsUpgrade) {
                    databaseInfo.version = version;
                    request.onupgradeneeded?.();
                }
                request.onsuccess?.();
            });

            return request;
        }),
    } as unknown as IDBFactory;
}

beforeEach(() => {
    databases = new Map();
    openShouldFail = false;
    transactionShouldFail = false;
    setOfflineUserId(null);
    vi.stubGlobal("indexedDB", createFakeIndexedDB());
});

describe("offlineStorage", () => {
    it("enfileira e recupera apenas mensagens do usuário offline atual", async () => {
        setOfflineUserId("user-1");
        await queuePendingMessage("room-1", "primeira");
        await queuePendingMessage("room-2", "segunda");

        const firstUser = await getPendingMessages();
        expect(firstUser).toHaveLength(2);
        expect(firstUser.map((m) => m.content).sort()).toEqual([
            "primeira",
            "segunda",
        ]);
        expect(firstUser.every((m) => m.userId === "user-1")).toBe(true);
        expect(new Set(firstUser.map((m) => m.id)).size).toBe(2);
        expect(firstUser.every((m) => !Number.isNaN(Date.parse(m.createdAt)))).toBe(
            true,
        );

        setOfflineUserId("user-2");
        await queuePendingMessage("room-3", "terceira");

        const secondUser = await getPendingMessages();
        expect(secondUser).toHaveLength(1);
        expect(secondUser[0]).toMatchObject({
            roomId: "room-3",
            content: "terceira",
            userId: "user-2",
        });
    });

    it("não consulta o banco e retorna vazio sem usuário offline definido", async () => {
        setOfflineUserId("user-1");
        await queuePendingMessage("room-1", "mensagem");
        setOfflineUserId(null);

        await expect(getPendingMessages()).resolves.toEqual([]);
        expect(getOfflineUserId()).toBeNull();
    });

    it("remove apenas a mensagem pendente escolhida", async () => {
        setOfflineUserId("user-1");
        await queuePendingMessage("room-1", "manter");
        await queuePendingMessage("room-1", "remover");

        const pending = await getPendingMessages();
        const target = pending.find((m) => m.content === "remover");
        expect(target).toBeDefined();

        await removePendingMessage(target!.id);

        const remaining = await getPendingMessages();
        expect(remaining.map((m) => m.content)).toEqual(["manter"]);
    });

    it("propaga erro quando o IndexedDB não abre", async () => {
        openShouldFail = true;
        setOfflineUserId("user-1");

        await expect(
            queuePendingMessage("room-1", "mensagem"),
        ).rejects.toThrow("open failed");
        await expect(getPendingMessages()).rejects.toThrow("open failed");
        await expect(removePendingMessage("id")).rejects.toThrow("open failed");
    });

    it("propaga erro de transação ao gravar", async () => {
        transactionShouldFail = true;
        setOfflineUserId("user-1");

        await expect(
            queuePendingMessage("room-1", "mensagem"),
        ).rejects.toThrow("tx failed");
    });
});
