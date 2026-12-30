import { describe, expect, it } from "vitest";
import {
    ROOMS_CACHE_VERSION,
    defaultConversationPreferences,
    normalizeConversationState,
    normalizeRoom,
    normalizeRoomList,
    parseRoomsCache,
    projectNormalizedRoom,
    serializeRoomsCache,
} from "../../../../features/chat/conversation/normalize";

function makeBaseRoomPayload(): Record<string, unknown> {
    return {
        _id: "r1",
        name: "Grupo",
        description: "Descrição",
        type: "group",
        visibility: "public",
        createdBy: "u1",
        participants: [
            { _id: "u1", name: "Ana", avatar: "ana.png" },
            { _id: "u2", name: "Beto" },
        ],
        admins: [{ _id: "u1", name: "Ana", avatar: "ana.png" }],
        avatar: "group.png",
        pinnedMessages: [],
        interests: ["ai", "design"],
        lastMessageAt: "2026-01-02T03:04:05.000Z",
        lastMessagePreview: "Olá",
    };
}

function makeRoomPayload(): Record<string, unknown> {
    return {
        ...makeBaseRoomPayload(),
        preferences: {
            pinned: true,
            muted: false,
            archived: false,
            markedUnread: true,
        },
        revision: 4,
        unreadCount: 3,
        mentionUnreadCount: 1,
    };
}

describe("normalizeRoom", () => {
    it("normaliza um payload completo preservando metadados e sem mutar a entrada", () => {
        const input = makeRoomPayload();
        const snapshot = structuredClone(input);

        const record = normalizeRoom(input);

        expect(record).not.toBeNull();
        expect(record).toMatchObject({
            roomId: "r1",
            initialized: true,
            appliedRevision: 4,
            confirmed: {
                preferences: {
                    pinned: true,
                    muted: false,
                    archived: false,
                    markedUnread: true,
                },
                unreadCount: 3,
                mentionUnreadCount: 1,
                revision: 4,
            },
        });
        expect(record?.base).not.toHaveProperty("preferences");
        expect(record?.base).not.toHaveProperty("revision");
        expect(record?.base).not.toHaveProperty("unreadCount");
        expect(record?.base).not.toHaveProperty("mentionUnreadCount");

        const room = projectNormalizedRoom(record!);
        expect(room).toMatchObject({
            _id: "r1",
            name: "Grupo",
            description: "Descrição",
            type: "group",
            visibility: "public",
            createdBy: "u1",
            avatar: "group.png",
            interests: ["ai", "design"],
            lastMessageAt: "2026-01-02T03:04:05.000Z",
            lastMessagePreview: "Olá",
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: true,
            },
            revision: 4,
            unreadCount: 3,
            mentionUnreadCount: 1,
        });
        expect(room.participants).toHaveLength(2);
        expect(input).toEqual(snapshot);

        room.preferences.pinned = false;
        expect(
            (input.preferences as { pinned: boolean }).pinned,
        ).toBe(true);
    });

    it("aplica padrões quando preferências, revisão e contagens estão ausentes", () => {
        const record = normalizeRoom(makeBaseRoomPayload());

        expect(record).not.toBeNull();
        expect(record?.confirmed).toEqual({
            preferences: defaultConversationPreferences(),
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 0,
        });
        expect(record?.appliedRevision).toBe(0);
        expect(record?.base).toMatchObject({
            _id: "r1",
            name: "Grupo",
            description: "Descrição",
            lastMessageAt: "2026-01-02T03:04:05.000Z",
        });
    });

    it.each([
        [
            "preferência com valor não booleano",
            {
                preferences: {
                    pinned: "true",
                    muted: false,
                    archived: false,
                    markedUnread: false,
                },
            },
        ],
        [
            "preferência incompleta",
            {
                preferences: {
                    pinned: true,
                    muted: false,
                    archived: false,
                },
            },
        ],
        [
            "preferência com campo inesperado",
            {
                preferences: {
                    pinned: true,
                    muted: false,
                    archived: false,
                    markedUnread: false,
                    extra: true,
                },
            },
        ],
        ["preferências nulas", { preferences: null }],
        ["revisão em string", { revision: "3" }],
        ["revisão negativa", { revision: -1 }],
        ["revisão fracionária", { revision: 1.5 }],
        ["não lidas em string", { unreadCount: "2" }],
        ["não lidas negativas", { unreadCount: -1 }],
        ["menções fracionárias", { mentionUnreadCount: 2.2 }],
        ["menções infinitas", { mentionUnreadCount: Infinity }],
    ])("rejeita estado opcional malformado: %s", (_label, patch) => {
        expect(
            normalizeRoom({ ...makeBaseRoomPayload(), ...patch }),
        ).toBeNull();
    });

    it("rejeita payloads sem identidade ou base válida", () => {
        expect(normalizeRoom(null)).toBeNull();
        expect(normalizeRoom([])).toBeNull();
        expect(normalizeRoom({ ...makeBaseRoomPayload(), _id: "" })).toBeNull();
        expect(
            normalizeRoom({ ...makeBaseRoomPayload(), type: "unknown" }),
        ).toBeNull();
        expect(
            normalizeRoom({ ...makeBaseRoomPayload(), participants: "none" }),
        ).toBeNull();
    });

    it("normaliza listas ignorando entradas inválidas e duplicadas", () => {
        const valid = makeRoomPayload();
        const records = normalizeRoomList([
            valid,
            { ...valid, preferences: { pinned: "yes" } },
            { ...valid, name: "Duplicada" },
            { ...makeBaseRoomPayload(), _id: "r2" },
        ]);

        expect(records?.map((record) => record.roomId)).toEqual(["r1", "r2"]);
        expect(records?.[0].base.name).toBe("Grupo");
        expect(normalizeRoomList("invalid")).toBeNull();
    });
});

describe("normalizeConversationState", () => {
    it("normaliza um ConversationStatePayload válido", () => {
        const state = normalizeConversationState({
            roomId: "r1",
            preferences: {
                pinned: false,
                muted: true,
                archived: true,
                markedUnread: false,
            },
            unreadCount: 5,
            mentionUnreadCount: 2,
            revision: 7,
        });

        expect(state).toEqual({
            preferences: {
                pinned: false,
                muted: true,
                archived: true,
                markedUnread: false,
            },
            unreadCount: 5,
            mentionUnreadCount: 2,
            revision: 7,
        });
    });

    it("aplica padrões de campos ausentes e rejeita valores malformados", () => {
        expect(normalizeConversationState({ roomId: "r1" })).toEqual({
            preferences: defaultConversationPreferences(),
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 0,
        });
        expect(normalizeConversationState({ roomId: "" })).toBeNull();
        expect(
            normalizeConversationState({ roomId: "r1", unreadCount: "5" }),
        ).toBeNull();
        expect(
            normalizeConversationState({
                roomId: "r1",
                preferences: { pinned: true },
            }),
        ).toBeNull();
    });
});

describe("rooms cache normalization", () => {
    it("converte o formato legado usando os mapas de contagem sem mutar a entrada", () => {
        const legacyRoom = {
            _id: "legacy",
            name: "Legado",
            description: "",
            type: "direct",
            participants: [],
            lastMessagePreview: "antigo",
        };
        const legacyCache = {
            rooms: [legacyRoom],
            unreadCounts: { legacy: 2 },
            mentionUnreadCounts: { legacy: 1 },
        };

        const parsed = parseRoomsCache(legacyCache);

        expect(parsed).toHaveLength(1);
        expect(parsed?.[0]).toMatchObject({
            roomId: "legacy",
            initialized: true,
            appliedRevision: 0,
            confirmed: {
                preferences: defaultConversationPreferences(),
                unreadCount: 2,
                mentionUnreadCount: 1,
                revision: 0,
            },
        });
        expect(legacyRoom).not.toHaveProperty("unreadCount");
        expect(legacyRoom).not.toHaveProperty("mentionUnreadCount");
        expect(legacyRoom).not.toHaveProperty("preferences");
    });

    it("serializa na versão atual e faz round-trip sem contagens paralelas", () => {
        const record = normalizeRoom(makeRoomPayload())!;
        const serialized = serializeRoomsCache([record]);

        expect(serialized.version).toBe(ROOMS_CACHE_VERSION);
        expect(Object.keys(serialized).sort()).toEqual(["records", "version"]);
        expect(serialized).not.toHaveProperty("unreadCounts");
        expect(serialized).not.toHaveProperty("mentionUnreadCounts");

        const reparsed = parseRoomsCache(serialized);
        expect(reparsed).toEqual([record]);
    });

    it("descarta cache desconhecido ou corrompido e entradas inválidas", () => {
        expect(parseRoomsCache(undefined)).toBeNull();
        expect(parseRoomsCache(null)).toBeNull();
        expect(parseRoomsCache({ rooms: "invalid" })).toBeNull();
        expect(
            parseRoomsCache({ version: ROOMS_CACHE_VERSION - 1, records: [] }),
        ).toBeNull();
        expect(
            parseRoomsCache({ version: ROOMS_CACHE_VERSION, records: "bad" }),
        ).toBeNull();

        const valid = serializeRoomsCache([
            normalizeRoom(makeRoomPayload())!,
        ]).records[0];
        const parsed = parseRoomsCache({
            version: ROOMS_CACHE_VERSION,
            records: [
                valid,
                { ...valid, confirmed: { ...valid.confirmed, revision: "9" } },
                "invalid",
            ],
        });
        expect(parsed?.map((record) => record.roomId)).toEqual(["r1"]);
    });

    it("rejeita valores de contagem legados malformados", () => {
        const legacyRoom = {
            _id: "legacy",
            name: "Legado",
            description: "",
            type: "direct",
            participants: [],
        };
        expect(
            parseRoomsCache({
                rooms: [legacyRoom],
                unreadCounts: { legacy: "2" },
            }),
        ).toEqual([]);
    });
});
