import { describe, expect, it, vi } from "vitest";
import { ConversationQueue } from "../../../../features/chat/conversation/queue";
import type { ConversationQueueHandlers } from "../../../../features/chat/conversation/queue";
import type { ConversationPreferencesPatch } from "../../../../features/chat/conversation/types";
import type { ConversationStatePayload } from "../../../../types";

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

function response(roomId: string, revision: number): ConversationStatePayload {
    return {
        roomId,
        preferences: {
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
        },
        unreadCount: 0,
        mentionUnreadCount: 0,
        revision,
    };
}

function createHandlers(
    execute: ConversationQueueHandlers["execute"],
    overrides: Partial<ConversationQueueHandlers> = {},
): ConversationQueueHandlers {
    const generation = 0;
    return {
        getGeneration: () => generation,
        hasRoom: () => true,
        execute,
        applyResponse: (_roomId, _intent, raw) =>
            raw as ConversationStatePayload,
        onChange: vi.fn(),
        ...overrides,
    };
}

async function flush(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

describe("ConversationQueue", () => {
    it("serializa mutações da mesma sala na ordem de enfileiramento", async () => {
        const queue = new ConversationQueue();
        const first = deferred<ConversationStatePayload>();
        const second = deferred<ConversationStatePayload>();
        const execute = vi
            .fn<ConversationQueueHandlers["execute"]>()
            .mockReturnValueOnce(first.promise)
            .mockReturnValueOnce(second.promise);
        const handlers = createHandlers(execute);

        const firstResult = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { pinned: true } },
            handlers,
        );
        const secondResult = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { muted: true } },
            handlers,
        );

        expect(queue.getPending("r1")).toHaveLength(2);
        expect(execute).toHaveBeenCalledTimes(1);
        expect(execute).toHaveBeenNthCalledWith(1, "r1", {
            kind: "preferences",
            patch: { pinned: true },
        });

        first.resolve(response("r1", 1));
        await flush();
        expect(execute).toHaveBeenCalledTimes(2);
        expect(execute).toHaveBeenNthCalledWith(2, "r1", {
            kind: "preferences",
            patch: { muted: true },
        });

        second.resolve(response("r1", 2));
        expect(await firstResult).toMatchObject({ ok: true });
        expect(await secondResult).toMatchObject({ ok: true });
        expect(queue.getPending("r1")).toHaveLength(0);
    });

    it("executa salas diferentes em paralelo", async () => {
        const queue = new ConversationQueue();
        const first = deferred<ConversationStatePayload>();
        const second = deferred<ConversationStatePayload>();
        const execute = vi
            .fn<ConversationQueueHandlers["execute"]>()
            .mockImplementation((roomId) =>
                roomId === "r1" ? first.promise : second.promise,
            );
        const handlers = createHandlers(execute);

        const r1 = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { pinned: true } },
            handlers,
        );
        const r2 = queue.enqueue(
            "r2",
            { kind: "preferences", patch: { pinned: true } },
            handlers,
        );

        expect(execute).toHaveBeenCalledTimes(2);
        expect(queue.getAllPending()).toMatchObject({
            r1: [{ roomId: "r1" }],
            r2: [{ roomId: "r2" }],
        });

        first.resolve(response("r1", 1));
        second.resolve(response("r2", 1));
        expect(await r1).toMatchObject({ ok: true });
        expect(await r2).toMatchObject({ ok: true });
    });

    it("remove apenas a operação que falhou e continua em ordem sem retry", async () => {
        const queue = new ConversationQueue();
        const first = deferred<ConversationStatePayload>();
        const second = deferred<ConversationStatePayload>();
        const execute = vi
            .fn<ConversationQueueHandlers["execute"]>()
            .mockReturnValueOnce(first.promise)
            .mockReturnValueOnce(second.promise);
        const handlers = createHandlers(execute);

        const failed = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { pinned: true } },
            handlers,
        );
        const next = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { muted: true } },
            handlers,
        );

        first.reject(new Error("falha"));
        const failedResult = await failed;
        expect(failedResult.ok).toBe(false);
        expect(failedResult.error).toBeInstanceOf(Error);
        await flush();
        expect(execute).toHaveBeenCalledTimes(2);
        expect(execute).toHaveBeenLastCalledWith("r1", {
            kind: "preferences",
            patch: { muted: true },
        });

        second.resolve(response("r1", 2));
        expect(await next).toMatchObject({ ok: true });
        await flush();
        expect(execute).toHaveBeenCalledTimes(2);
        expect(queue.getPending("r1")).toHaveLength(0);
    });

    it("cancela fila e ignora resultado atrasado ao remover a sala", async () => {
        const queue = new ConversationQueue();
        const inFlight = deferred<ConversationStatePayload>();
        const execute = vi
            .fn<ConversationQueueHandlers["execute"]>()
            .mockReturnValue(inFlight.promise);
        const applyResponse = vi.fn(
            (_roomId: string, _intent: unknown, raw: unknown) =>
                raw as ConversationStatePayload,
        );
        const handlers = createHandlers(execute, { applyResponse });

        const first = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { pinned: true } },
            handlers,
        );
        const second = queue.enqueue(
            "r1",
            { kind: "unread" },
            handlers,
        );

        queue.cancelRoom("r1");
        await expect(first).resolves.toEqual({ ok: false, cancelled: true });
        await expect(second).resolves.toEqual({ ok: false, cancelled: true });
        expect(queue.getPending("r1")).toHaveLength(0);

        inFlight.resolve(response("r1", 3));
        await flush();
        expect(applyResponse).not.toHaveBeenCalled();
        expect(execute).toHaveBeenCalledTimes(1);
    });

    it("cancela todas as salas ao trocar de autenticação e ignora respostas antigas", async () => {
        const queue = new ConversationQueue();
        const first = deferred<ConversationStatePayload>();
        const second = deferred<ConversationStatePayload>();
        const execute = vi
            .fn<ConversationQueueHandlers["execute"]>()
            .mockImplementation((roomId) =>
                roomId === "r1" ? first.promise : second.promise,
            );
        const applyResponse = vi.fn(
            (_roomId: string, _intent: unknown, raw: unknown) =>
                raw as ConversationStatePayload,
        );
        const handlers = createHandlers(execute, { applyResponse });

        const r1 = queue.enqueue(
            "r1",
            { kind: "preferences", patch: { pinned: true } },
            handlers,
        );
        const r2 = queue.enqueue("r2", { kind: "unread" }, handlers);

        queue.cancelAll();
        await expect(r1).resolves.toEqual({ ok: false, cancelled: true });
        await expect(r2).resolves.toEqual({ ok: false, cancelled: true });

        first.resolve(response("r1", 1));
        second.resolve(response("r2", 1));
        await flush();
        expect(applyResponse).not.toHaveBeenCalled();
    });

    it("envia patches exatos sem alternar valores", async () => {
        const queue = new ConversationQueue();
        const execute = vi
            .fn<ConversationQueueHandlers["execute"]>()
            .mockResolvedValue(response("r1", 1));
        const handlers = createHandlers(execute);
        const patch: ConversationPreferencesPatch = {
            pinned: false,
            muted: true,
            archived: false,
        };

        await queue.enqueue(
            "r1",
            { kind: "preferences", patch },
            handlers,
        );

        expect(execute).toHaveBeenCalledWith("r1", {
            kind: "preferences",
            patch,
        });
    });
});
