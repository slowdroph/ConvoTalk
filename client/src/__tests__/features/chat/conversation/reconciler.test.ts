import { describe, expect, it } from "vitest";
import type {
    ConversationMessageEvent,
    ConversationPreferencesPayload,
} from "../../../../types";
import {
    applyAuthoritativeState,
    applyConversationMessageDelta,
    projectConversationState,
    reconcileSnapshot,
} from "../../../../features/chat/conversation/reconciler";
import type {
    ConversationState,
    NormalizedConversationRecord,
    PendingConversationOperation,
} from "../../../../features/chat/conversation/types";

interface StateInput {
    preferences?: Partial<ConversationPreferencesPayload>;
    unreadCount?: number;
    mentionUnreadCount?: number;
    revision?: number;
}

function state(overrides: StateInput = {}): ConversationState {
    const { preferences, ...rest } = overrides;
    return {
        preferences: {
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
            ...preferences,
        },
        unreadCount: rest.unreadCount ?? 0,
        mentionUnreadCount: rest.mentionUnreadCount ?? 0,
        revision: rest.revision ?? 0,
    };
}

function record(
    overrides: Partial<Omit<NormalizedConversationRecord, "confirmed">> & {
        confirmed?: StateInput;
    } = {},
): NormalizedConversationRecord {
    const { confirmed, ...rest } = overrides;
    const nextState = state(confirmed);
    return {
        roomId: "r1",
        base: {
            _id: "r1",
            name: "Sala",
            description: "",
            type: "group",
            participants: [],
            lastMessageAt: "2026-01-01T00:00:00.000Z",
            lastMessagePreview: "antiga",
        },
        confirmed: nextState,
        initialized: true,
        appliedRevision: nextState.revision,
        ...rest,
    };
}

function messageEvent(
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

describe("applyAuthoritativeState", () => {
    it("aceita o primeiro estado de um registro não inicializado, inclusive revisão 0", () => {
        const result = applyAuthoritativeState(
            record({ initialized: false, confirmed: { unreadCount: 9 } }),
            state({ revision: 0, unreadCount: 2 }),
        );

        expect(result.outcome).toBe("applied");
        expect(result.record.initialized).toBe(true);
        expect(result.record.confirmed.unreadCount).toBe(2);
        expect(result.record.appliedRevision).toBe(0);
    });

    it("ignora revisão mais antiga, trata igual como duplicata e aplica revisão maior", () => {
        const current = record({ confirmed: { revision: 3, unreadCount: 2 } });

        const older = applyAuthoritativeState(
            current,
            state({ revision: 2, unreadCount: 0 }),
        );
        expect(older.outcome).toBe("ignored");
        expect(older.record).toBe(current);
        expect(older.record.confirmed.unreadCount).toBe(2);

        const equal = applyAuthoritativeState(
            current,
            state({ revision: 3, unreadCount: 0 }),
        );
        expect(equal.outcome).toBe("duplicate");
        expect(equal.record).toBe(current);

        const newer = applyAuthoritativeState(
            current,
            state({ revision: 4, unreadCount: 5 }),
        );
        expect(newer.outcome).toBe("applied");
        expect(newer.record.confirmed.unreadCount).toBe(5);
        expect(newer.record.appliedRevision).toBe(4);
        expect(newer.gap).toBe(false);
    });

    it("sinaliza gap quando a nova revisão salta mais de uma unidade", () => {
        const result = applyAuthoritativeState(
            record({ confirmed: { revision: 1 } }),
            state({ revision: 4 }),
        );

        expect(result.outcome).toBe("applied");
        expect(result.record.appliedRevision).toBe(4);
        expect(result.gap).toBe(true);
    });

    it("preserva contagens derivadas locais quando solicitado", () => {
        const current = record({
            confirmed: {
                revision: 2,
                unreadCount: 4,
                mentionUnreadCount: 1,
            },
        });
        const result = applyAuthoritativeState(
            current,
            state({
                revision: 3,
                unreadCount: 0,
                mentionUnreadCount: 0,
                preferences: { muted: true },
            }),
            { preserveDerivedCounts: true },
        );

        expect(result.outcome).toBe("applied");
        expect(result.record.confirmed).toEqual({
            preferences: {
                pinned: false,
                muted: true,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 4,
            mentionUnreadCount: 1,
            revision: 3,
        });
    });
});

describe("projectConversationState", () => {
    const base = state({
        revision: 5,
        unreadCount: 3,
        mentionUnreadCount: 1,
        preferences: { markedUnread: true },
    });

    it("projeta patches em ordem sem alterar contagens ou revisão", () => {
        const pending: PendingConversationOperation[] = [
            {
                id: 1,
                roomId: "r1",
                intent: { kind: "preferences", patch: { pinned: true } },
            },
            {
                id: 2,
                roomId: "r1",
                intent: { kind: "preferences", patch: { muted: true } },
            },
            {
                id: 3,
                roomId: "r1",
                intent: { kind: "preferences", patch: { archived: true } },
            },
        ];

        const projected = projectConversationState(base, pending);
        expect(projected).toEqual({
            preferences: {
                pinned: true,
                muted: true,
                archived: true,
                markedUnread: true,
            },
            unreadCount: 3,
            mentionUnreadCount: 1,
            revision: 5,
        });
        expect(base.preferences.pinned).toBe(false);
    });

    it("aplica o último patch da mesma preferência e preserva pinned ao arquivar", () => {
        const projected = projectConversationState(base, [
            {
                id: 1,
                roomId: "r1",
                intent: { kind: "preferences", patch: { pinned: true } },
            },
            {
                id: 2,
                roomId: "r1",
                intent: { kind: "preferences", patch: { pinned: false } },
            },
            {
                id: 3,
                roomId: "r1",
                intent: { kind: "preferences", patch: { archived: true } },
            },
        ]);

        expect(projected.preferences).toEqual({
            pinned: false,
            muted: false,
            archived: true,
            markedUnread: true,
        });
        expect(projected.unreadCount).toBe(3);
    });

    it("marca unread otimisticamente e não limpa nada para read", () => {
        const unread = projectConversationState(state(), [
            { id: 1, roomId: "r1", intent: { kind: "unread" } },
        ]);
        expect(unread.preferences.markedUnread).toBe(true);

        const read = projectConversationState(base, [
            { id: 1, roomId: "r1", intent: { kind: "read" } },
        ]);
        expect(read).toEqual(base);
    });
});

describe("reconcileSnapshot", () => {
    const options = {
        requestStartDeltaSeq: 0,
        getRoomDeltaSeq: () => 0,
    };

    it("adiciona salas desconhecidas e informa as removidas", () => {
        const existingR1 = record({ roomId: "r1" });
        const snapshotR2 = record({
            roomId: "r2",
            base: { ...record().base, _id: "r2", name: "Nova" },
            confirmed: { revision: 2, unreadCount: 1 },
        });

        const result = reconcileSnapshot([existingR1], [snapshotR2], options);

        expect(result.records.map((item) => item.roomId)).toEqual(["r2"]);
        expect(result.records[0].confirmed.revision).toBe(2);
        expect(result.removedRoomIds).toEqual(["r1"]);
        expect(result.needsRefetch).toBe(false);
    });

    it("aceita snapshot com revisão maior com base, preferências e contagens", () => {
        const existing = record({
            confirmed: { revision: 2, unreadCount: 1 },
        });
        const snapshot = record({
            base: {
                ...record().base,
                name: "Renomeada",
                lastMessagePreview: "snapshot",
            },
            confirmed: {
                revision: 4,
                unreadCount: 5,
                mentionUnreadCount: 2,
                preferences: { pinned: true, muted: true },
            },
        });

        const result = reconcileSnapshot([existing], [snapshot], options);

        expect(result.records[0].confirmed).toMatchObject({
            revision: 4,
            unreadCount: 5,
            mentionUnreadCount: 2,
            preferences: { pinned: true, muted: true },
        });
        expect(result.records[0].base.name).toBe("Renomeada");
        expect(result.lowerRevisionRoomIds).toEqual([]);
        expect(result.needsRefetch).toBe(false);
    });

    it("em revisão igual atualiza base e contagens mas preserva preferências", () => {
        const existing = record({
            confirmed: {
                revision: 3,
                unreadCount: 4,
                mentionUnreadCount: 2,
                preferences: { pinned: true, markedUnread: true },
            },
        });
        const snapshot = record({
            base: { ...record().base, name: "Atualizada" },
            confirmed: {
                revision: 3,
                unreadCount: 0,
                mentionUnreadCount: 0,
                preferences: { pinned: false, markedUnread: false },
            },
        });

        const result = reconcileSnapshot([existing], [snapshot], options);

        expect(result.records[0].base.name).toBe("Atualizada");
        expect(result.records[0].confirmed).toEqual({
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: true,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 3,
        });
        expect(result.needsRefetch).toBe(true);
    });

    it("em revisão igual com preferências coincidentes aplica contagens sem refetch", () => {
        const existing = record({
            confirmed: {
                revision: 3,
                unreadCount: 4,
                mentionUnreadCount: 2,
                preferences: { markedUnread: true },
            },
        });
        const snapshot = record({
            base: { ...record().base, name: "Atualizada" },
            confirmed: {
                revision: 3,
                unreadCount: 0,
                mentionUnreadCount: 0,
                preferences: { markedUnread: true },
            },
        });

        const result = reconcileSnapshot([existing], [snapshot], options);

        expect(result.records[0].confirmed).toEqual({
            preferences: {
                pinned: false,
                muted: false,
                archived: false,
                markedUnread: true,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 3,
        });
        expect(result.needsRefetch).toBe(false);
    });

    it("ignora snapshot com revisão menor e sinaliza refetch", () => {
        const existing = record({
            base: { ...record().base, name: "Mais nova" },
            confirmed: { revision: 5, unreadCount: 2 },
        });
        const snapshot = record({
            base: { ...record().base, name: "Antiga" },
            confirmed: { revision: 4, unreadCount: 0 },
        });

        const result = reconcileSnapshot([existing], [snapshot], options);

        expect(result.records[0]).toBe(existing);
        expect(result.records[0].base.name).toBe("Mais nova");
        expect(result.records[0].confirmed.unreadCount).toBe(2);
        expect(result.lowerRevisionRoomIds).toEqual(["r1"]);
        expect(result.needsRefetch).toBe(true);
    });

    it("protege delta de mensagem mais novo que o snapshot em andamento", () => {
        const existing = record({
            base: {
                ...record().base,
                name: "Nome antigo",
                lastMessageAt: "2026-01-05T00:00:00.000Z",
                lastMessagePreview: "mais nova",
            },
            confirmed: {
                revision: 2,
                unreadCount: 3,
                mentionUnreadCount: 1,
            },
        });
        const snapshot = record({
            base: {
                ...record().base,
                name: "Nome novo",
                lastMessageAt: "2026-01-01T00:00:00.000Z",
                lastMessagePreview: "antiga",
            },
            confirmed: {
                revision: 3,
                unreadCount: 0,
                mentionUnreadCount: 0,
                preferences: { muted: true },
            },
        });

        const result = reconcileSnapshot([existing], [snapshot], {
            requestStartDeltaSeq: 0,
            getRoomDeltaSeq: (roomId) => (roomId === "r1" ? 2 : 0),
        });

        expect(result.records[0].base.name).toBe("Nome novo");
        expect(result.records[0].base.lastMessageAt).toBe(
            "2026-01-05T00:00:00.000Z",
        );
        expect(result.records[0].base.lastMessagePreview).toBe("mais nova");
        expect(result.records[0].confirmed).toEqual({
            preferences: {
                pinned: false,
                muted: true,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 3,
            mentionUnreadCount: 1,
            revision: 3,
        });
        expect(result.deltaConflictRoomIds).toEqual(["r1"]);
        expect(result.needsRefetch).toBe(true);
    });
});

describe("applyConversationMessageDelta", () => {
    const context = { currentUserId: "me", activeRoomId: null };

    it("atualiza preview e timestamp quando a mensagem é mais nova", () => {
        const result = applyConversationMessageDelta(
            record(),
            messageEvent(),
            context,
        );

        expect(result.changed).toBe(true);
        expect(result.record.base.lastMessagePreview).toBe("nova");
        expect(result.record.base.lastMessageAt).toBe(
            "2026-01-02T00:00:00.000Z",
        );
        expect(result.record.confirmed.unreadCount).toBe(1);
    });

    it("não retrocede preview nem timestamp com evento mais antigo", () => {
        const current = record({
            base: {
                ...record().base,
                lastMessageAt: "2026-01-05T00:00:00.000Z",
                lastMessagePreview: "mais nova",
            },
        });
        const result = applyConversationMessageDelta(
            current,
            messageEvent({
                createdAt: "2026-01-02T00:00:00.000Z",
                preview: "antiga",
            }),
            context,
        );

        expect(result.record.base.lastMessagePreview).toBe("mais nova");
        expect(result.record.base.lastMessageAt).toBe(
            "2026-01-05T00:00:00.000Z",
        );
        expect(result.record.confirmed.unreadCount).toBe(1);
    });

    it("não incrementa unread nem menção para mensagem própria", () => {
        const result = applyConversationMessageDelta(
            record(),
            messageEvent({
                sender: { _id: "me", name: "Eu", avatar: "" },
                mentionedUserIds: ["me"],
            }),
            context,
        );

        expect(result.record.base.lastMessagePreview).toBe("nova");
        expect(result.record.confirmed.unreadCount).toBe(0);
        expect(result.record.confirmed.mentionUnreadCount).toBe(0);
    });

    it("não incrementa unread nem menção na sala ativa", () => {
        const result = applyConversationMessageDelta(
            record(),
            messageEvent({ mentionedUserIds: ["me"] }),
            { ...context, activeRoomId: "r1" },
        );

        expect(result.record.base.lastMessagePreview).toBe("nova");
        expect(result.record.confirmed.unreadCount).toBe(0);
        expect(result.record.confirmed.mentionUnreadCount).toBe(0);
    });

    it("incrementa menção quando o usuário atual é mencionado", () => {
        const result = applyConversationMessageDelta(
            record(),
            messageEvent({ mentionedUserIds: ["me", "outro"] }),
            context,
        );

        expect(result.record.confirmed.unreadCount).toBe(1);
        expect(result.record.confirmed.mentionUnreadCount).toBe(1);
    });

    it("mantém preferências de arquivado e mudo ao atualizar contagens", () => {
        const current = record({
            confirmed: {
                preferences: { archived: true, muted: true },
                unreadCount: 2,
            },
        });
        const result = applyConversationMessageDelta(
            current,
            messageEvent(),
            context,
        );

        expect(result.record.confirmed.preferences).toEqual({
            pinned: false,
            muted: true,
            archived: true,
            markedUnread: false,
        });
        expect(result.record.confirmed.unreadCount).toBe(3);
    });

    it("não altera nada para evento antigo de mensagem própria na sala ativa", () => {
        const current = record({
            base: {
                ...record().base,
                lastMessageAt: "2026-01-05T00:00:00.000Z",
            },
        });
        const result = applyConversationMessageDelta(
            current,
            messageEvent({
                sender: { _id: "me", name: "Eu", avatar: "" },
                createdAt: "2026-01-02T00:00:00.000Z",
            }),
            { ...context, activeRoomId: "r1" },
        );

        expect(result.changed).toBe(false);
        expect(result.record).toBe(current);
    });
});
