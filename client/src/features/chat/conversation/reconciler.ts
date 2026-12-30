import type { ConversationMessageEvent } from "../../../types";
import type {
    ConversationPreferencesPatch,
    ConversationState,
    NormalizedConversationRecord,
    PendingConversationOperation,
    RoomBaseFields,
} from "./types";

function clonePreferences(
    preferences: ConversationState["preferences"],
): ConversationState["preferences"] {
    return { ...preferences };
}

function cloneState(state: ConversationState): ConversationState {
    return {
        preferences: clonePreferences(state.preferences),
        unreadCount: state.unreadCount,
        mentionUnreadCount: state.mentionUnreadCount,
        revision: state.revision,
    };
}

function preferencesEqual(
    left: ConversationState["preferences"],
    right: ConversationState["preferences"],
): boolean {
    return (
        left.pinned === right.pinned &&
        left.muted === right.muted &&
        left.archived === right.archived &&
        left.markedUnread === right.markedUnread
    );
}

export type AuthoritativeApplyOutcome =
    | "ignored"
    | "duplicate"
    | "applied";

export interface AuthoritativeApplyResult {
    record: NormalizedConversationRecord;
    outcome: AuthoritativeApplyOutcome;
    gap: boolean;
}

export interface AuthoritativeApplyOptions {
    preserveDerivedCounts?: boolean;
}

export function applyAuthoritativeState(
    record: NormalizedConversationRecord,
    incoming: ConversationState,
    options: AuthoritativeApplyOptions = {},
): AuthoritativeApplyResult {
    if (!record.initialized) {
        return {
            record: {
                ...record,
                confirmed: cloneState(incoming),
                initialized: true,
                appliedRevision: incoming.revision,
            },
            outcome: "applied",
            gap: false,
        };
    }

    if (incoming.revision < record.appliedRevision) {
        return { record, outcome: "ignored", gap: false };
    }

    if (incoming.revision === record.appliedRevision) {
        return { record, outcome: "duplicate", gap: false };
    }

    const gap = incoming.revision > record.appliedRevision + 1;
    const confirmed = options.preserveDerivedCounts
        ? {
              preferences: clonePreferences(incoming.preferences),
              unreadCount: record.confirmed.unreadCount,
              mentionUnreadCount: record.confirmed.mentionUnreadCount,
              revision: incoming.revision,
          }
        : cloneState(incoming);
    return {
        record: {
            ...record,
            confirmed,
            initialized: true,
            appliedRevision: incoming.revision,
        },
        outcome: "applied",
        gap,
    };
}

function applyPreferencesPatch(
    preferences: ConversationState["preferences"],
    patch: ConversationPreferencesPatch,
): void {
    if (typeof patch.pinned === "boolean") preferences.pinned = patch.pinned;
    if (typeof patch.muted === "boolean") preferences.muted = patch.muted;
    if (typeof patch.archived === "boolean") {
        preferences.archived = patch.archived;
    }
}

export function projectConversationState(
    confirmed: ConversationState,
    pending: readonly PendingConversationOperation[],
): ConversationState {
    const preferences = clonePreferences(confirmed.preferences);
    for (const operation of pending) {
        if (operation.intent.kind === "preferences") {
            applyPreferencesPatch(preferences, operation.intent.patch);
        } else if (operation.intent.kind === "unread") {
            preferences.markedUnread = true;
        }
    }
    return {
        preferences,
        unreadCount: confirmed.unreadCount,
        mentionUnreadCount: confirmed.mentionUnreadCount,
        revision: confirmed.revision,
    };
}

export function projectConversationRecord(
    record: NormalizedConversationRecord,
    pending: readonly PendingConversationOperation[],
): NormalizedConversationRecord {
    return {
        ...record,
        base: { ...record.base },
        confirmed: projectConversationState(record.confirmed, pending),
    };
}

function preserveMessageDerivedBase(
    existing: RoomBaseFields,
    incoming: RoomBaseFields,
): RoomBaseFields {
    return {
        ...incoming,
        lastMessageAt: existing.lastMessageAt,
        lastMessagePreview: existing.lastMessagePreview,
    };
}

export interface SnapshotReconcileOptions {
    requestStartDeltaSeq: number;
    getRoomDeltaSeq: (roomId: string) => number;
}

export interface SnapshotReconcileResult {
    records: NormalizedConversationRecord[];
    removedRoomIds: string[];
    deltaConflictRoomIds: string[];
    lowerRevisionRoomIds: string[];
    needsRefetch: boolean;
}

export function reconcileSnapshot(
    existingRecords: readonly NormalizedConversationRecord[],
    snapshotRecords: readonly NormalizedConversationRecord[],
    options: SnapshotReconcileOptions,
): SnapshotReconcileResult {
    const existingById = new Map(
        existingRecords.map((record) => [record.roomId, record]),
    );
    const snapshotIds = new Set(
        snapshotRecords.map((record) => record.roomId),
    );
    const removedRoomIds = existingRecords
        .filter((record) => !snapshotIds.has(record.roomId))
        .map((record) => record.roomId);

    const records: NormalizedConversationRecord[] = [];
    const deltaConflictRoomIds: string[] = [];
    const lowerRevisionRoomIds: string[] = [];
    let needsRefetch = false;

    for (const snapshotRecord of snapshotRecords) {
        const roomId = snapshotRecord.roomId;
        const existing = existingById.get(roomId);
        const deltaConflict =
            options.getRoomDeltaSeq(roomId) > options.requestStartDeltaSeq;
        if (deltaConflict) {
            deltaConflictRoomIds.push(roomId);
            needsRefetch = true;
        }

        if (!existing || !existing.initialized) {
            if (existing && deltaConflict) {
                records.push({
                    ...snapshotRecord,
                    base: preserveMessageDerivedBase(
                        existing.base,
                        snapshotRecord.base,
                    ),
                    confirmed: {
                        ...snapshotRecord.confirmed,
                        unreadCount: existing.confirmed.unreadCount,
                        mentionUnreadCount:
                            existing.confirmed.mentionUnreadCount,
                    },
                    initialized: true,
                    appliedRevision: snapshotRecord.confirmed.revision,
                });
            } else {
                records.push({
                    ...snapshotRecord,
                    base: { ...snapshotRecord.base },
                    confirmed: cloneState(snapshotRecord.confirmed),
                    initialized: true,
                    appliedRevision: snapshotRecord.confirmed.revision,
                });
            }
            continue;
        }

        const appliedRevision = existing.appliedRevision;
        const snapshotRevision = snapshotRecord.confirmed.revision;

        if (snapshotRevision > appliedRevision) {
            records.push({
                roomId,
                base: deltaConflict
                    ? preserveMessageDerivedBase(
                          existing.base,
                          snapshotRecord.base,
                      )
                    : { ...snapshotRecord.base },
                confirmed: {
                    preferences: clonePreferences(
                        snapshotRecord.confirmed.preferences,
                    ),
                    unreadCount: deltaConflict
                        ? existing.confirmed.unreadCount
                        : snapshotRecord.confirmed.unreadCount,
                    mentionUnreadCount: deltaConflict
                        ? existing.confirmed.mentionUnreadCount
                        : snapshotRecord.confirmed.mentionUnreadCount,
                    revision: snapshotRevision,
                },
                initialized: true,
                appliedRevision: snapshotRevision,
            });
            continue;
        }

        if (snapshotRevision === appliedRevision) {
            const preferenceConflict = !preferencesEqual(
                existing.confirmed.preferences,
                snapshotRecord.confirmed.preferences,
            );
            if (preferenceConflict) {
                needsRefetch = true;
            }
            records.push({
                roomId,
                base: deltaConflict
                    ? preserveMessageDerivedBase(
                          existing.base,
                          snapshotRecord.base,
                      )
                    : { ...snapshotRecord.base },
                confirmed: {
                    preferences: clonePreferences(
                        existing.confirmed.preferences,
                    ),
                    unreadCount: deltaConflict
                        ? existing.confirmed.unreadCount
                        : snapshotRecord.confirmed.unreadCount,
                    mentionUnreadCount: deltaConflict
                        ? existing.confirmed.mentionUnreadCount
                        : snapshotRecord.confirmed.mentionUnreadCount,
                    revision: existing.confirmed.revision,
                },
                initialized: true,
                appliedRevision,
            });
            continue;
        }

        records.push(existing);
        lowerRevisionRoomIds.push(roomId);
        needsRefetch = true;
    }

    return {
        records,
        removedRoomIds,
        deltaConflictRoomIds,
        lowerRevisionRoomIds,
        needsRefetch,
    };
}

export interface MessageDeltaContext {
    currentUserId: string | null;
    activeRoomId: string | null;
}

export interface MessageDeltaResult {
    record: NormalizedConversationRecord;
    changed: boolean;
}

export function applyConversationMessageDelta(
    record: NormalizedConversationRecord,
    event: ConversationMessageEvent,
    context: MessageDeltaContext,
): MessageDeltaResult {
    const incomingTime = Date.parse(event.createdAt);
    const existingTime = record.base.lastMessageAt
        ? Date.parse(record.base.lastMessageAt)
        : Number.NaN;
    const hasExistingTime =
        Number.isFinite(existingTime) && existingTime > 0;
    let changed = false;
    let base = record.base;

    if (!hasExistingTime || incomingTime > existingTime) {
        base = {
            ...record.base,
            lastMessageAt: event.createdAt,
            lastMessagePreview: event.preview,
        };
        changed = true;
    }

    const isSelf =
        context.currentUserId !== null &&
        event.sender._id === context.currentUserId;
    const isActive = record.roomId === context.activeRoomId;
    let unreadCount = record.confirmed.unreadCount;
    let mentionUnreadCount = record.confirmed.mentionUnreadCount;

    if (!isSelf && !isActive) {
        unreadCount += 1;
        changed = true;
        if (
            context.currentUserId !== null &&
            event.mentionedUserIds.includes(context.currentUserId)
        ) {
            mentionUnreadCount += 1;
        }
    }

    const confirmed =
        unreadCount !== record.confirmed.unreadCount ||
        mentionUnreadCount !== record.confirmed.mentionUnreadCount
            ? {
                  ...record.confirmed,
                  unreadCount,
                  mentionUnreadCount,
                  preferences: clonePreferences(
                      record.confirmed.preferences,
                  ),
              }
            : record.confirmed;

    return {
        record: changed ? { ...record, base, confirmed } : record,
        changed,
    };
}
