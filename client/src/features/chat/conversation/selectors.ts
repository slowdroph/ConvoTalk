import type {
    ConversationBadge,
    ConversationCues,
    ConversationSections,
    ConversationSelectorRoom,
} from "./types";

function activityTimestamp(value?: string): number {
    if (!value) return 0;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

export function compareByActivity(
    a: Pick<ConversationSelectorRoom, "_id" | "lastMessageAt">,
    b: Pick<ConversationSelectorRoom, "_id" | "lastMessageAt">,
): number {
    const timeDifference =
        activityTimestamp(b.lastMessageAt) -
        activityTimestamp(a.lastMessageAt);
    if (timeDifference !== 0) return timeDifference;
    if (a._id < b._id) return -1;
    if (a._id > b._id) return 1;
    return 0;
}

export function isEffectivelyUnread(
    room: ConversationSelectorRoom,
): boolean {
    return (
        (room.unreadCount ?? 0) > 0 ||
        (room.mentionUnreadCount ?? 0) > 0 ||
        room.preferences?.markedUnread === true
    );
}

export function selectConversationSections<
    T extends ConversationSelectorRoom,
>(rooms: readonly T[]): ConversationSections<T> {
    const pinned: T[] = [];
    const recent: T[] = [];
    const archived: T[] = [];

    for (const room of rooms) {
        if (room.preferences?.archived === true) {
            archived.push(room);
        } else if (room.preferences?.pinned === true) {
            pinned.push(room);
        } else {
            recent.push(room);
        }
    }

    pinned.sort(compareByActivity);
    recent.sort(compareByActivity);
    archived.sort(compareByActivity);

    return { pinned, recent, archived };
}

export function selectFirstActiveRoom<
    T extends ConversationSelectorRoom,
>(rooms: readonly T[]): T | null {
    const { pinned, recent } = selectConversationSections(rooms);
    return pinned[0] ?? recent[0] ?? null;
}

export function selectArchivedUnreadHint(
    rooms: readonly ConversationSelectorRoom[],
): boolean {
    return rooms.some(
        (room) =>
            room.preferences?.archived === true && isEffectivelyUnread(room),
    );
}

export function selectConversationBadge(
    room: ConversationSelectorRoom,
): ConversationBadge | null {
    const mentionCount = room.mentionUnreadCount ?? 0;
    if (mentionCount > 0) return { kind: "mention", count: mentionCount };

    const unreadCount = room.unreadCount ?? 0;
    if (unreadCount > 0) return { kind: "unread", count: unreadCount };

    if (room.preferences?.markedUnread === true) return { kind: "manual" };
    return null;
}

export function selectConversationCues(
    room: ConversationSelectorRoom,
): ConversationCues {
    const badge = selectConversationBadge(room);
    return {
        pinned: room.preferences?.pinned === true,
        muted: room.preferences?.muted === true,
        manualUnread: badge?.kind === "manual",
        effectivelyUnread: isEffectivelyUnread(room),
        badge,
    };
}

export function selectUnreadCountMap(
    rooms: readonly ConversationSelectorRoom[],
): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const room of rooms) {
        const count = room.unreadCount ?? 0;
        if (count > 0) counts[room._id] = count;
    }
    return counts;
}

export function selectMentionUnreadCountMap(
    rooms: readonly ConversationSelectorRoom[],
): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const room of rooms) {
        const count = room.mentionUnreadCount ?? 0;
        if (count > 0) counts[room._id] = count;
    }
    return counts;
}

export function selectTotalUnread(
    rooms: readonly ConversationSelectorRoom[],
): number {
    return rooms.reduce(
        (total, room) => total + (room.unreadCount ?? 0),
        0,
    );
}
