import { describe, expect, it } from "vitest";
import type { ConversationPreferencesPayload } from "../../../../types";
import type { NormalizedRoom } from "../../../../features/chat/conversation/types";
import {
    compareByActivity,
    isEffectivelyUnread,
    selectArchivedUnreadHint,
    selectConversationBadge,
    selectConversationCues,
    selectConversationSections,
    selectFirstActiveRoom,
    selectMentionUnreadCountMap,
    selectTotalUnread,
    selectUnreadCountMap,
} from "../../../../features/chat/conversation/selectors";

function makeRoom(
    overrides: Partial<Omit<NormalizedRoom, "preferences">> & {
        preferences?: Partial<ConversationPreferencesPayload>;
    } = {},
): NormalizedRoom {
    const { preferences, ...rest } = overrides;
    return {
        _id: "r1",
        name: "Sala",
        description: "",
        type: "group",
        participants: [],
        preferences: {
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
            ...preferences,
        },
        revision: 0,
        unreadCount: 0,
        mentionUnreadCount: 0,
        ...rest,
    };
}

describe("compareByActivity", () => {
    it("ordena por lastMessageAt descendente e desempata por _id ascendente", () => {
        const rooms = [
            makeRoom({ _id: "b", lastMessageAt: "2026-01-01T00:00:00.000Z" }),
            makeRoom({ _id: "a", lastMessageAt: "2026-01-01T00:00:00.000Z" }),
            makeRoom({ _id: "c", lastMessageAt: "2026-01-02T00:00:00.000Z" }),
            makeRoom({ _id: "d" }),
            makeRoom({ _id: "e", lastMessageAt: "not-a-date" }),
        ];

        const sorted = [...rooms].sort(compareByActivity);

        expect(sorted.map((room) => room._id)).toEqual([
            "c",
            "a",
            "b",
            "d",
            "e",
        ]);
    });

    it("trata timestamp ausente como zero", () => {
        const dated = makeRoom({
            _id: "z",
            lastMessageAt: "2026-01-01T00:00:00.000Z",
        });
        const missing = makeRoom({ _id: "a" });

        expect(compareByActivity(dated, missing)).toBeLessThan(0);
        expect(compareByActivity(missing, dated)).toBeGreaterThan(0);
    });
});

describe("selectConversationSections", () => {
    it("separa Pinned, Recent e Archived sem duplicar nem perder salas", () => {
        const rooms = [
            makeRoom({
                _id: "p1",
                lastMessageAt: "2026-01-01T00:00:00.000Z",
                preferences: { pinned: true },
            }),
            makeRoom({
                _id: "p2",
                lastMessageAt: "2026-01-03T00:00:00.000Z",
                preferences: { pinned: true },
            }),
            makeRoom({
                _id: "r1",
                lastMessageAt: "2026-01-02T00:00:00.000Z",
            }),
            makeRoom({ _id: "r2" }),
            makeRoom({
                _id: "a1",
                lastMessageAt: "2026-01-05T00:00:00.000Z",
                preferences: { archived: true, pinned: true },
            }),
            makeRoom({
                _id: "a2",
                lastMessageAt: "2026-01-04T00:00:00.000Z",
                preferences: { archived: true },
            }),
        ];

        const sections = selectConversationSections(rooms);

        expect(sections.pinned.map((room) => room._id)).toEqual(["p2", "p1"]);
        expect(sections.recent.map((room) => room._id)).toEqual(["r1", "r2"]);
        expect(sections.archived.map((room) => room._id)).toEqual(["a1", "a2"]);

        const allIds = [
            ...sections.pinned,
            ...sections.recent,
            ...sections.archived,
        ].map((room) => room._id);
        expect(allIds).toHaveLength(rooms.length);
        expect(new Set(allIds).size).toBe(rooms.length);
    });

    it("mantém salas arquivadas e fixadas fora do grupo Pinned", () => {
        const archivedPinned = makeRoom({
            _id: "a1",
            preferences: { archived: true, pinned: true },
        });

        const sections = selectConversationSections([archivedPinned]);

        expect(sections.archived).toEqual([archivedPinned]);
        expect(sections.pinned).toEqual([]);
        expect(sections.recent).toEqual([]);
        expect(sections.archived[0].preferences.pinned).toBe(true);
    });

    it("restaura o agrupamento Pinned ao desarquivar uma sala fixada", () => {
        const archived = makeRoom({
            _id: "a1",
            preferences: { archived: true, pinned: true },
        });
        const unarchived = {
            ...archived,
            preferences: {
                ...archived.preferences,
                archived: false,
            },
        };

        const sections = selectConversationSections([unarchived]);

        expect(sections.pinned.map((room) => room._id)).toEqual(["a1"]);
        expect(sections.archived).toEqual([]);
    });
});

describe("selectFirstActiveRoom", () => {
    it("prioriza Pinned e usa ordem canônica ignorando Archived", () => {
        const rooms = [
            makeRoom({
                _id: "recent-new",
                lastMessageAt: "2026-01-05T00:00:00.000Z",
            }),
            makeRoom({
                _id: "pinned-old",
                lastMessageAt: "2026-01-01T00:00:00.000Z",
                preferences: { pinned: true },
            }),
            makeRoom({
                _id: "archived-new",
                lastMessageAt: "2026-01-06T00:00:00.000Z",
                preferences: { archived: true, pinned: true },
            }),
            makeRoom({
                _id: "pinned-new",
                lastMessageAt: "2026-01-03T00:00:00.000Z",
                preferences: { pinned: true },
            }),
        ];

        expect(selectFirstActiveRoom(rooms)?._id).toBe("pinned-new");
    });

    it("escolhe o Recent mais recente quando não há Pinned", () => {
        const rooms = [
            makeRoom({
                _id: "recent-old",
                lastMessageAt: "2026-01-01T00:00:00.000Z",
            }),
            makeRoom({
                _id: "recent-new",
                lastMessageAt: "2026-01-04T00:00:00.000Z",
            }),
            makeRoom({
                _id: "archived-newest",
                lastMessageAt: "2026-01-08T00:00:00.000Z",
                preferences: { archived: true },
            }),
        ];

        expect(selectFirstActiveRoom(rooms)?._id).toBe("recent-new");
    });

    it("retorna null quando só existem salas arquivadas", () => {
        expect(
            selectFirstActiveRoom([
                makeRoom({
                    _id: "archived",
                    preferences: { archived: true },
                }),
            ]),
        ).toBeNull();
    });
});

describe("unread and cue selectors", () => {
    it("considera não lida efetiva por contagem, menção ou marcador manual", () => {
        expect(isEffectivelyUnread(makeRoom())).toBe(false);
        expect(isEffectivelyUnread(makeRoom({ unreadCount: 1 }))).toBe(true);
        expect(
            isEffectivelyUnread(makeRoom({ mentionUnreadCount: 1 })),
        ).toBe(true);
        expect(
            isEffectivelyUnread(
                makeRoom({ preferences: { markedUnread: true } }),
            ),
        ).toBe(true);
    });

    it("expõe apenas um booleano de atividade não lida para arquivadas", () => {
        const activeUnread = makeRoom({ _id: "r1", unreadCount: 2 });
        expect(selectArchivedUnreadHint([activeUnread])).toBe(false);

        const archivedUnread = makeRoom({
            _id: "a1",
            unreadCount: 1,
            preferences: { archived: true },
        });
        const archivedMention = makeRoom({
            _id: "a2",
            mentionUnreadCount: 1,
            preferences: { archived: true },
        });
        const archivedManual = makeRoom({
            _id: "a3",
            preferences: { archived: true, markedUnread: true },
        });

        expect(selectArchivedUnreadHint([archivedUnread])).toBe(true);
        expect(selectArchivedUnreadHint([archivedMention])).toBe(true);
        expect(selectArchivedUnreadHint([archivedManual])).toBe(true);
        expect(
            selectArchivedUnreadHint([
                makeRoom({ _id: "a4", preferences: { archived: true } }),
            ]),
        ).toBe(false);
    });

    it("prioriza menção, depois contagem numérica e por fim ponto manual", () => {
        expect(
            selectConversationBadge(
                makeRoom({ unreadCount: 5, mentionUnreadCount: 2 }),
            ),
        ).toEqual({ kind: "mention", count: 2 });
        expect(
            selectConversationBadge(makeRoom({ unreadCount: 5 })),
        ).toEqual({ kind: "unread", count: 5 });
        expect(
            selectConversationBadge(
                makeRoom({ preferences: { markedUnread: true } }),
            ),
        ).toEqual({ kind: "manual" });
        expect(
            selectConversationBadge(
                makeRoom({
                    unreadCount: 5,
                    preferences: { markedUnread: true },
                }),
            ),
        ).toEqual({ kind: "unread", count: 5 });
        expect(selectConversationBadge(makeRoom())).toBeNull();
    });

    it("mantém badges em salas silenciadas e expõe pistas de estado", () => {
        const mutedUnread = makeRoom({
            unreadCount: 3,
            preferences: { muted: true, pinned: true },
        });
        expect(selectConversationCues(mutedUnread)).toEqual({
            pinned: true,
            muted: true,
            manualUnread: false,
            effectivelyUnread: true,
            badge: { kind: "unread", count: 3 },
        });

        const manualOnly = makeRoom({
            preferences: { markedUnread: true },
        });
        expect(selectConversationCues(manualOnly)).toEqual({
            pinned: false,
            muted: false,
            manualUnread: true,
            effectivelyUnread: true,
            badge: { kind: "manual" },
        });

        expect(
            selectConversationCues(
                makeRoom({
                    unreadCount: 2,
                    mentionUnreadCount: 1,
                    preferences: { markedUnread: true, muted: true },
                }),
            ),
        ).toMatchObject({
            muted: true,
            manualUnread: false,
            badge: { kind: "mention", count: 1 },
        });
    });

    it("deriva mapas de contagem e total numérico de não lidas", () => {
        const rooms = [
            makeRoom({ _id: "r1", unreadCount: 2, mentionUnreadCount: 1 }),
            makeRoom({
                _id: "r2",
                mentionUnreadCount: 3,
                preferences: { markedUnread: true },
            }),
            makeRoom({ _id: "r3", unreadCount: 5 }),
        ];

        expect(selectUnreadCountMap(rooms)).toEqual({ r1: 2, r3: 5 });
        expect(selectMentionUnreadCountMap(rooms)).toEqual({ r1: 1, r2: 3 });
        expect(selectTotalUnread(rooms)).toBe(7);
    });
});
