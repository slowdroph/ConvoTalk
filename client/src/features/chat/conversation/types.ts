import type {
    ConversationPreferencesPayload,
    Room,
} from "../../../types";

export type RoomBaseFields = Omit<
    Room,
    "preferences" | "revision" | "unreadCount" | "mentionUnreadCount"
>;

export interface ConversationState {
    preferences: ConversationPreferencesPayload;
    unreadCount: number;
    mentionUnreadCount: number;
    revision: number;
}

export interface NormalizedConversationRecord {
    roomId: string;
    base: RoomBaseFields;
    confirmed: ConversationState;
    initialized: boolean;
    appliedRevision: number;
}

export interface NormalizedRoom extends RoomBaseFields {
    preferences: ConversationPreferencesPayload;
    revision: number;
    unreadCount: number;
    mentionUnreadCount: number;
}

export interface ConversationSelectorRoom {
    _id: string;
    lastMessageAt?: string;
    preferences?: ConversationPreferencesPayload;
    unreadCount?: number;
    mentionUnreadCount?: number;
}

export interface ConversationSections<
    T extends ConversationSelectorRoom = NormalizedRoom,
> {
    pinned: T[];
    recent: T[];
    archived: T[];
}

export type ConversationBadge =
    | { kind: "mention"; count: number }
    | { kind: "unread"; count: number }
    | { kind: "manual" };

export interface ConversationCues {
    pinned: boolean;
    muted: boolean;
    manualUnread: boolean;
    effectivelyUnread: boolean;
    badge: ConversationBadge | null;
}

export interface RoomsCachePayload {
    version: number;
    records: NormalizedConversationRecord[];
}
