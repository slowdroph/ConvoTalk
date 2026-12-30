import type { ConversationStatePayload } from "../../../types";
import type {
    ConversationMutationResult,
    ConversationOperationIntent,
    PendingConversationOperation,
} from "./types";

export interface ConversationQueueHandlers {
    getGeneration: () => number;
    hasRoom: (roomId: string) => boolean;
    execute: (
        roomId: string,
        intent: ConversationOperationIntent,
    ) => Promise<unknown>;
    applyResponse: (
        roomId: string,
        intent: ConversationOperationIntent,
        response: unknown,
    ) => ConversationStatePayload;
    onChange: () => void;
}

export class ConversationQueue {
    private readonly queues = new Map<
        string,
        PendingConversationOperation[]
    >();
    private readonly inFlight = new Map<string, number>();
    private readonly roomEpochs = new Map<string, number>();
    private readonly resolvers = new Map<
        number,
        (result: ConversationMutationResult) => void
    >();
    private nextId = 1;

    getPending(roomId: string): readonly PendingConversationOperation[] {
        return this.queues.get(roomId) ?? [];
    }

    getAllPending(): Record<string, PendingConversationOperation[]> {
        const pending: Record<string, PendingConversationOperation[]> = {};
        for (const [roomId, queue] of this.queues) {
            if (queue.length > 0) pending[roomId] = [...queue];
        }
        return pending;
    }

    enqueue(
        roomId: string,
        intent: ConversationOperationIntent,
        handlers: ConversationQueueHandlers,
    ): Promise<ConversationMutationResult> {
        const operation: PendingConversationOperation = {
            id: this.nextId++,
            roomId,
            intent,
        };
        const existing = this.queues.get(roomId);
        if (existing) existing.push(operation);
        else this.queues.set(roomId, [operation]);

        const promise = new Promise<ConversationMutationResult>((resolve) => {
            this.resolvers.set(operation.id, resolve);
        });
        handlers.onChange();
        void this.process(roomId, handlers);
        return promise;
    }

    cancelRoom(roomId: string): void {
        const epoch = this.roomEpochs.get(roomId) ?? 0;
        this.roomEpochs.set(roomId, epoch + 1);
        const pending = this.queues.get(roomId) ?? [];
        this.queues.delete(roomId);
        this.inFlight.delete(roomId);
        for (const operation of pending) {
            this.settle(operation.id, { ok: false, cancelled: true });
        }
    }

    cancelAll(): void {
        const roomIds = new Set([
            ...this.queues.keys(),
            ...this.inFlight.keys(),
        ]);
        for (const roomId of roomIds) {
            this.cancelRoom(roomId);
        }
    }

    private settle(
        operationId: number,
        result: ConversationMutationResult,
    ): boolean {
        const resolver = this.resolvers.get(operationId);
        if (!resolver) return false;
        this.resolvers.delete(operationId);
        resolver(result);
        return true;
    }

    private removeOperation(roomId: string, operationId: number): void {
        const queue = this.queues.get(roomId);
        if (!queue) return;
        const remaining = queue.filter(
            (operation) => operation.id !== operationId,
        );
        if (remaining.length > 0) this.queues.set(roomId, remaining);
        else this.queues.delete(roomId);
    }

    private isCurrent(
        roomId: string,
        operationId: number,
        generation: number,
        epoch: number,
        handlers: ConversationQueueHandlers,
    ): boolean {
        return (
            handlers.getGeneration() === generation &&
            (this.roomEpochs.get(roomId) ?? 0) === epoch &&
            handlers.hasRoom(roomId) &&
            this.queues.get(roomId)?.[0]?.id === operationId &&
            this.resolvers.has(operationId)
        );
    }

    private async process(
        roomId: string,
        handlers: ConversationQueueHandlers,
    ): Promise<void> {
        if (this.inFlight.has(roomId)) return;
        const operation = this.queues.get(roomId)?.[0];
        if (!operation) return;

        const generation = handlers.getGeneration();
        const epoch = this.roomEpochs.get(roomId) ?? 0;
        this.inFlight.set(roomId, operation.id);

        try {
            const response = await handlers.execute(
                roomId,
                operation.intent,
            );
            if (
                !this.isCurrent(
                    roomId,
                    operation.id,
                    generation,
                    epoch,
                    handlers,
                )
            ) {
                this.settle(operation.id, { ok: false, cancelled: true });
                return;
            }

            const state = handlers.applyResponse(
                roomId,
                operation.intent,
                response,
            );
            if (
                !this.isCurrent(
                    roomId,
                    operation.id,
                    generation,
                    epoch,
                    handlers,
                )
            ) {
                this.settle(operation.id, { ok: false, cancelled: true });
                return;
            }

            this.removeOperation(roomId, operation.id);
            handlers.onChange();
            this.settle(operation.id, { ok: true, state });
        } catch (error) {
            if (
                !this.isCurrent(
                    roomId,
                    operation.id,
                    generation,
                    epoch,
                    handlers,
                )
            ) {
                this.settle(operation.id, { ok: false, cancelled: true });
                return;
            }
            this.removeOperation(roomId, operation.id);
            handlers.onChange();
            this.settle(operation.id, { ok: false, error });
        } finally {
            if (this.inFlight.get(roomId) === operation.id) {
                this.inFlight.delete(roomId);
            }
            if (
                this.queues.get(roomId)?.[0] &&
                !this.inFlight.has(roomId)
            ) {
                void this.process(roomId, handlers);
            }
        }
    }
}
