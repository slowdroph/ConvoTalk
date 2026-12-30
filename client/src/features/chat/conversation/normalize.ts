import type {
    ConversationMessageEvent,
    ConversationPreferencesPayload,
} from "../../../types";
import type {
    ConversationState,
    NormalizedConversationRecord,
    NormalizedRoom,
    RoomBaseFields,
    RoomsCachePayload,
} from "./types";

export const ROOMS_CACHE_VERSION = 2;

const PREFERENCE_KEYS = [
    "pinned",
    "muted",
    "archived",
    "markedUnread",
] as const;

const STATE_KEYS = new Set([
    "preferences",
    "revision",
    "unreadCount",
    "mentionUnreadCount",
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function defaultConversationPreferences(): ConversationPreferencesPayload {
    return {
        pinned: false,
        muted: false,
        archived: false,
        markedUnread: false,
    };
}

function normalizePreferences(
    input: unknown,
): ConversationPreferencesPayload | null {
    if (input === undefined) return defaultConversationPreferences();
    if (!isPlainRecord(input)) return null;

    if (Object.keys(input).length !== PREFERENCE_KEYS.length) return null;
    for (const key of PREFERENCE_KEYS) {
        if (!(key in input) || typeof input[key] !== "boolean") return null;
    }

    return {
        pinned: input.pinned as boolean,
        muted: input.muted as boolean,
        archived: input.archived as boolean,
        markedUnread: input.markedUnread as boolean,
    };
}

function normalizeNonNegativeInteger(input: unknown): number | null {
    if (input === undefined) return 0;
    if (
        typeof input !== "number" ||
        !Number.isFinite(input) ||
        !Number.isInteger(input) ||
        input < 0
    ) {
        return null;
    }
    return input;
}

function normalizeStateFields(
    input: Record<string, unknown>,
): ConversationState | null {
    const preferences = normalizePreferences(input.preferences);
    if (!preferences) return null;

    const unreadCount = normalizeNonNegativeInteger(input.unreadCount);
    const mentionUnreadCount = normalizeNonNegativeInteger(
        input.mentionUnreadCount,
    );
    const revision = normalizeNonNegativeInteger(input.revision);

    if (
        unreadCount === null ||
        mentionUnreadCount === null ||
        revision === null
    ) {
        return null;
    }

    return {
        preferences,
        unreadCount,
        mentionUnreadCount,
        revision,
    };
}

export function normalizeConversationState(
    input: unknown,
): ConversationState | null {
    if (!isPlainRecord(input)) return null;
    if (typeof input.roomId !== "string" || input.roomId.trim() === "") {
        return null;
    }
    return normalizeStateFields(input);
}

export function parseConversationStatePayload(
    input: unknown,
): { roomId: string; state: ConversationState } | null {
    if (!isPlainRecord(input)) return null;
    if (typeof input.roomId !== "string" || input.roomId.trim() === "") {
        return null;
    }
    if (
        !("preferences" in input) ||
        !("revision" in input) ||
        !("unreadCount" in input) ||
        !("mentionUnreadCount" in input)
    ) {
        return null;
    }
    const state = normalizeStateFields(input);
    if (!state) return null;
    return { roomId: input.roomId, state };
}

export function parseConversationMessageEvent(
    input: unknown,
): ConversationMessageEvent | null {
    if (!isPlainRecord(input)) return null;
    if (
        typeof input.roomId !== "string" ||
        input.roomId.trim() === "" ||
        typeof input.messageId !== "string" ||
        input.messageId.trim() === "" ||
        typeof input.preview !== "string" ||
        typeof input.createdAt !== "string" ||
        !Number.isFinite(Date.parse(input.createdAt)) ||
        !Array.isArray(input.mentionedUserIds) ||
        !input.mentionedUserIds.every((id) => typeof id === "string")
    ) {
        return null;
    }
    if (!isPlainRecord(input.sender)) return null;
    const sender = input.sender;
    if (
        typeof sender._id !== "string" ||
        sender._id.trim() === "" ||
        typeof sender.name !== "string" ||
        typeof sender.avatar !== "string"
    ) {
        return null;
    }
    return {
        roomId: input.roomId,
        messageId: input.messageId,
        sender: {
            _id: sender._id,
            name: sender.name,
            avatar: sender.avatar,
        },
        preview: input.preview,
        createdAt: input.createdAt,
        mentionedUserIds: [...input.mentionedUserIds],
    };
}

function isRoomBaseCandidate(input: Record<string, unknown>): boolean {
    return (
        typeof input._id === "string" &&
        input._id.trim() !== "" &&
        typeof input.name === "string" &&
        typeof input.description === "string" &&
        (input.type === "direct" || input.type === "group") &&
        Array.isArray(input.participants)
    );
}

function extractBaseFields(input: Record<string, unknown>): RoomBaseFields {
    const base: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
        if (!STATE_KEYS.has(key)) base[key] = value;
    }
    return base as unknown as RoomBaseFields;
}

export function normalizeRoom(
    input: unknown,
): NormalizedConversationRecord | null {
    if (!isPlainRecord(input) || !isRoomBaseCandidate(input)) return null;

    const confirmed = normalizeStateFields(input);
    if (!confirmed) return null;

    const base = extractBaseFields(input);
    return {
        roomId: base._id,
        base,
        confirmed,
        initialized: true,
        appliedRevision: confirmed.revision,
    };
}

export function normalizeRoomList(
    input: unknown,
): NormalizedConversationRecord[] | null {
    if (!Array.isArray(input)) return null;

    const records: NormalizedConversationRecord[] = [];
    const seen = new Set<string>();
    for (const item of input) {
        const record = normalizeRoom(item);
        if (!record || seen.has(record.roomId)) continue;
        seen.add(record.roomId);
        records.push(record);
    }
    return records;
}

export function extractRoomBaseFields(input: unknown): RoomBaseFields | null {
    if (!isPlainRecord(input)) return null;
    if (typeof input._id !== "string" || input._id.trim() === "") return null;
    return extractBaseFields(input);
}

export function projectNormalizedRoom(
    record: NormalizedConversationRecord,
): NormalizedRoom {
    return {
        ...record.base,
        preferences: { ...record.confirmed.preferences },
        revision: record.confirmed.revision,
        unreadCount: record.confirmed.unreadCount,
        mentionUnreadCount: record.confirmed.mentionUnreadCount,
    };
}

export function serializeRoomsCache(
    records: readonly NormalizedConversationRecord[],
): RoomsCachePayload {
    return {
        version: ROOMS_CACHE_VERSION,
        records: records.map((record) => ({
            roomId: record.roomId,
            base: { ...record.base },
            confirmed: {
                preferences: { ...record.confirmed.preferences },
                unreadCount: record.confirmed.unreadCount,
                mentionUnreadCount: record.confirmed.mentionUnreadCount,
                revision: record.confirmed.revision,
            },
            initialized: record.initialized,
            appliedRevision: record.appliedRevision,
        })),
    };
}

function normalizeCachedRecord(
    input: unknown,
): NormalizedConversationRecord | null {
    if (!isPlainRecord(input)) return null;

    if (!("base" in input) || !("confirmed" in input)) {
        return normalizeRoom(input);
    }

    if (
        typeof input.roomId !== "string" ||
        !isPlainRecord(input.base) ||
        !isPlainRecord(input.confirmed)
    ) {
        return null;
    }
    if (input.base._id !== input.roomId) return null;

    const candidate: Record<string, unknown> = {
        ...input.base,
        preferences: input.confirmed.preferences,
        revision: input.confirmed.revision,
        unreadCount: input.confirmed.unreadCount,
        mentionUnreadCount: input.confirmed.mentionUnreadCount,
    };
    return normalizeRoom(candidate);
}

function adaptLegacyCachedRoom(
    input: unknown,
    unreadCounts: unknown,
    mentionUnreadCounts: unknown,
): unknown {
    if (!isPlainRecord(input)) return input;

    const adapted: Record<string, unknown> = { ...input };
    const roomId = typeof input._id === "string" ? input._id : null;
    if (!roomId) return adapted;

    if (
        adapted.unreadCount === undefined &&
        isPlainRecord(unreadCounts) &&
        unreadCounts[roomId] !== undefined
    ) {
        adapted.unreadCount = unreadCounts[roomId];
    }
    if (
        adapted.mentionUnreadCount === undefined &&
        isPlainRecord(mentionUnreadCounts) &&
        mentionUnreadCounts[roomId] !== undefined
    ) {
        adapted.mentionUnreadCount = mentionUnreadCounts[roomId];
    }
    return adapted;
}

function collectNormalizedRecords(
    candidates: readonly unknown[],
    normalize: (item: unknown) => NormalizedConversationRecord | null,
): NormalizedConversationRecord[] {
    const records: NormalizedConversationRecord[] = [];
    const seen = new Set<string>();
    for (const item of candidates) {
        const record = normalize(item);
        if (!record || seen.has(record.roomId)) continue;
        seen.add(record.roomId);
        records.push(record);
    }
    return records;
}

export function parseRoomsCache(
    input: unknown,
): NormalizedConversationRecord[] | null {
    if (!isPlainRecord(input)) return null;

    if ("version" in input) {
        if (input.version !== ROOMS_CACHE_VERSION) return null;
        if (!Array.isArray(input.records)) return null;
        return collectNormalizedRecords(input.records, normalizeCachedRecord);
    }

    if (!Array.isArray(input.rooms)) return null;
    return collectNormalizedRecords(input.rooms, (item) =>
        normalizeRoom(
            adaptLegacyCachedRoom(
                item,
                input.unreadCounts,
                input.mentionUnreadCounts,
            ),
        ),
    );
}
