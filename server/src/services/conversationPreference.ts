import mongoose, { Types } from "mongoose";
import type { Server as SocketIOServer } from "socket.io";
import type {
    ConversationPreferencesPayload,
    ConversationStatePayload,
} from "../../../shared/types";
import ConversationPreference from "../models/ConversationPreference";
import Message from "../models/Message";
import Room from "../models/Room";
import { getSocketIO } from "../config/io";
import { logger } from "../config/logger";
import { ForbiddenError, NotFoundError } from "../utils/errors";
import { emitConversationState } from "../utils/socket";

interface PreferenceDoc {
    _id?: Types.ObjectId;
    userId?: Types.ObjectId | string;
    roomId?: Types.ObjectId | string;
    pinnedAt?: Date | null;
    mutedAt?: Date | null;
    archivedAt?: Date | null;
    markedUnreadAt?: Date | null;
    revision?: number;
}

export interface RoomPreferenceSnapshot {
    preferences: ConversationPreferencesPayload;
    revision: number;
}

export interface ConversationPreferenceUpdates {
    pinned?: boolean;
    muted?: boolean;
    archived?: boolean;
}

interface PreferencePipelineUpdates extends ConversationPreferenceUpdates {
    markedUnread?: "set" | "clear";
}

const DEFAULT_PREFERENCES: ConversationPreferencesPayload = {
    pinned: false,
    muted: false,
    archived: false,
    markedUnread: false,
};

function safeErrorIdentity(error: unknown): {
    errorName: string;
    errorCode?: string | number;
} {
    if (error instanceof Error) {
        const code = (error as { code?: unknown }).code;
        return {
            errorName: error.name,
            ...(typeof code === "string" || typeof code === "number"
                ? { errorCode: code }
                : {}),
        };
    }
    return { errorName: "UnknownError" };
}

function isDuplicateKeyError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const candidate = error as {
        code?: unknown;
        cause?: { code?: unknown };
    };
    return candidate.code === 11000 || candidate.cause?.code === 11000;
}

export function defaultConversationPreferences(): ConversationPreferencesPayload {
    return { ...DEFAULT_PREFERENCES };
}

function toPreferencesPayload(
    doc: PreferenceDoc | null | undefined,
): ConversationPreferencesPayload {
    if (!doc) return defaultConversationPreferences();
    return {
        pinned: Boolean(doc.pinnedAt),
        muted: Boolean(doc.mutedAt),
        archived: Boolean(doc.archivedAt),
        markedUnread: Boolean(doc.markedUnreadAt),
    };
}

function extractLastReadAt(lastReadAt: unknown, userId: string): Date | null {
    if (!lastReadAt) return null;
    let raw: unknown;
    if (lastReadAt instanceof Map) {
        raw = lastReadAt.get(userId);
    } else if (typeof lastReadAt === "object") {
        raw = (lastReadAt as Record<string, unknown>)[userId];
    }
    if (!raw) return null;
    const date = raw instanceof Date ? raw : new Date(String(raw));
    return Number.isNaN(date.getTime()) ? null : date;
}

function buildPreferencePipeline(
    now: Date,
    updates: PreferencePipelineUpdates,
): mongoose.PipelineStage[] {
    const preserve = (field: string) => ({ $ifNull: [`$${field}`, null] });
    const setIfNull = (field: string) => ({
        $cond: [
            { $eq: [preserve(field), null] },
            now,
            `$${field}`,
        ],
    });

    const set: Record<string, unknown> = {
        pinnedAt:
            updates.pinned === undefined
                ? preserve("pinnedAt")
                : updates.pinned
                  ? setIfNull("pinnedAt")
                  : null,
        mutedAt:
            updates.muted === undefined
                ? preserve("mutedAt")
                : updates.muted
                  ? setIfNull("mutedAt")
                  : null,
        archivedAt:
            updates.archived === undefined
                ? preserve("archivedAt")
                : updates.archived
                  ? setIfNull("archivedAt")
                  : null,
        markedUnreadAt:
            updates.markedUnread === undefined
                ? preserve("markedUnreadAt")
                : updates.markedUnread === "set"
                  ? setIfNull("markedUnreadAt")
                  : null,
        revision: { $add: [{ $ifNull: ["$revision", 0] }, 1] },
        createdAt: { $ifNull: ["$createdAt", now] },
        updatedAt: now,
    };

    return [{ $set: set }];
}

async function applyPreferenceUpdate(
    userId: string,
    roomId: string,
    updates: PreferencePipelineUpdates,
): Promise<PreferenceDoc> {
    const filter = {
        userId: new Types.ObjectId(userId),
        roomId: new Types.ObjectId(roomId),
    };
    const pipeline = buildPreferencePipeline(new Date(), updates);

    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            const doc = await ConversationPreference.findOneAndUpdate(
                filter,
                pipeline,
                {
                    upsert: true,
                    returnDocument: "after",
                    updatePipeline: true,
                },
            ).lean<PreferenceDoc>();
            if (!doc) {
                throw new Error(
                    "Conversation preference update returned no document.",
                );
            }
            return doc;
        } catch (error) {
            if (attempt === 0 && isDuplicateKeyError(error)) continue;
            throw error;
        }
    }

    throw new Error("Conversation preference update failed.");
}

async function assertRoomParticipant(
    roomId: string,
    userId: string,
): Promise<void> {
    const room = await Room.findById(roomId)
        .select("participants")
        .lean<{ participants?: Array<Types.ObjectId | string> }>();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }
    const isParticipant = (room.participants ?? []).some(
        (participant) => String(participant) === String(userId),
    );
    if (!isParticipant) {
        throw new ForbiddenError("You are not a member of this conversation.");
    }
}

async function countUnreadMessages(
    userId: string,
    roomId: string,
    lastReadAt: Date | null,
): Promise<{ unreadCount: number; mentionUnreadCount: number }> {
    const userObjId = new Types.ObjectId(userId);
    const roomObjId = new Types.ObjectId(roomId);
    const match: Record<string, unknown> = {
        room: roomObjId,
        sender: { $ne: userObjId },
        type: { $ne: "system" },
        deleted: { $ne: true },
        deletedFor: { $ne: userObjId },
    };
    if (lastReadAt) {
        match.createdAt = { $gt: lastReadAt };
    }

    const [unreadCount, mentionUnreadCount] = await Promise.all([
        Message.countDocuments(match),
        Message.countDocuments({ ...match, mentions: userObjId }),
    ]);
    return { unreadCount, mentionUnreadCount };
}

async function computeConversationState(
    userId: string,
    roomId: string,
    prefDoc: PreferenceDoc,
): Promise<ConversationStatePayload> {
    const room = await Room.findById(roomId)
        .select("lastReadAt")
        .lean<{ lastReadAt?: unknown }>();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }
    const lastReadAt = extractLastReadAt(room.lastReadAt, userId);
    const { unreadCount, mentionUnreadCount } = await countUnreadMessages(
        userId,
        roomId,
        lastReadAt,
    );
    return {
        roomId,
        preferences: toPreferencesPayload(prefDoc),
        unreadCount,
        mentionUnreadCount,
        revision: typeof prefDoc.revision === "number" ? prefDoc.revision : 0,
    };
}

export async function getPreferencesForRooms(
    userId: string,
    roomIds: Array<string | Types.ObjectId>,
): Promise<Map<string, RoomPreferenceSnapshot>> {
    const result = new Map<string, RoomPreferenceSnapshot>();
    if (roomIds.length === 0) return result;

    const docs = await ConversationPreference.find({
        userId: new Types.ObjectId(userId),
        roomId: { $in: roomIds },
    }).lean<PreferenceDoc[]>();

    for (const doc of docs) {
        if (!doc.roomId) continue;
        result.set(String(doc.roomId), {
            preferences: toPreferencesPayload(doc),
            revision: typeof doc.revision === "number" ? doc.revision : 0,
        });
    }
    return result;
}

export async function performReadTransition(
    userId: string,
    roomId: string,
    io: SocketIOServer | null = getSocketIO(),
): Promise<ConversationStatePayload> {
    const cursorTimestamp = new Date();
    try {
        const updatedRoom = await Room.findOneAndUpdate(
            { _id: roomId },
            { $max: { [`lastReadAt.${userId}`]: cursorTimestamp } },
            { returnDocument: "after" },
        )
            .select("_id")
            .lean();
        if (!updatedRoom) {
            throw new NotFoundError("Room not found.");
        }
    } catch (error) {
        logger.error(
            {
                userId,
                roomId,
                phase: "room_cursor",
                ...safeErrorIdentity(error),
            },
            "conversation read transition failed",
        );
        throw error;
    }

    let prefDoc: PreferenceDoc;
    try {
        prefDoc = await applyPreferenceUpdate(userId, roomId, {
            markedUnread: "clear",
        });
    } catch (error) {
        logger.error(
            {
                userId,
                roomId,
                phase: "preference",
                ...safeErrorIdentity(error),
            },
            "conversation read transition failed",
        );
        throw error;
    }

    const state = await computeConversationState(userId, roomId, prefDoc);
    await emitConversationState(io, userId, state);
    return state;
}

export async function updateConversationPreferences(
    userId: string,
    roomId: string,
    updates: ConversationPreferenceUpdates,
    io: SocketIOServer | null = getSocketIO(),
): Promise<ConversationStatePayload> {
    await assertRoomParticipant(roomId, userId);
    const prefDoc = await applyPreferenceUpdate(userId, roomId, updates);
    const state = await computeConversationState(userId, roomId, prefDoc);
    await emitConversationState(io, userId, state);
    return state;
}

export async function markConversationRead(
    userId: string,
    roomId: string,
    io: SocketIOServer | null = getSocketIO(),
): Promise<ConversationStatePayload> {
    await assertRoomParticipant(roomId, userId);
    return performReadTransition(userId, roomId, io);
}

export async function markConversationUnread(
    userId: string,
    roomId: string,
    io: SocketIOServer | null = getSocketIO(),
): Promise<ConversationStatePayload> {
    await assertRoomParticipant(roomId, userId);
    const prefDoc = await applyPreferenceUpdate(userId, roomId, {
        markedUnread: "set",
    });
    const state = await computeConversationState(userId, roomId, prefDoc);
    await emitConversationState(io, userId, state);
    return state;
}

export async function deleteUserRoomPreference(
    userId: string,
    roomId: string,
): Promise<void> {
    await ConversationPreference.deleteOne({
        userId: new Types.ObjectId(userId),
        roomId: new Types.ObjectId(roomId),
    });
}

export async function deleteRoomPreferences(roomId: string): Promise<void> {
    await ConversationPreference.deleteMany({
        roomId: new Types.ObjectId(roomId),
    });
}

export async function deletePreferencesForRooms(
    roomIds: string[],
): Promise<void> {
    if (roomIds.length === 0) return;
    await ConversationPreference.deleteMany({
        roomId: {
            $in: roomIds.map((roomId) => new Types.ObjectId(roomId)),
        },
    });
}

export async function deleteUserPreferences(userId: string): Promise<void> {
    await ConversationPreference.deleteMany({
        userId: new Types.ObjectId(userId),
    });
}

export async function getMutedUserIdsForRoom(
    userIds: Array<string | Types.ObjectId>,
    roomId: string,
): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const mutedIds = await ConversationPreference.distinct("userId", {
        userId: {
            $in: userIds.map((id) => new Types.ObjectId(String(id))),
        },
        roomId: new Types.ObjectId(roomId),
        mutedAt: { $ne: null },
    });
    return new Set(
        (mutedIds as Array<Types.ObjectId | string>).map((id) => String(id)),
    );
}
