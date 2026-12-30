import { Types } from "mongoose";
import type { Server as SocketIOServer } from "socket.io";
import Activity, { ACTIVITY_TTL_SECONDS } from "../models/Activity";
import Room from "../models/Room";
import Message from "../models/Message";
import Friendship from "../models/Friendship";
import User from "../models/User";
import type { IActivity } from "../types";
import type {
    ActivityItemPayload,
    ActivityPagePayload,
    ActivityReadPayload,
    ActivityTargetPayload,
    ActivityType,
    ActivityUnreadCountPayload,
    PublicUserPayload,
} from "../../../shared/types";
import { PUBLIC_USER_SELECT } from "../constants";
import { areUsersBlocked } from "../utils/blocked";
import { ValidationError } from "../utils/errors";
import { childLogger } from "../config/logger";
import { emitToUser } from "../utils/socket";

const activityLogger = childLogger({ component: "activity" });

export const ACTIVITY_RETENTION_MS = ACTIVITY_TTL_SECONDS * 1000;
export const UNREAD_CANDIDATE_CAP = 500;
const UNREAD_BATCH_SIZE = 100;
const LIST_MAX_BATCHES = 3;
const PREVIEW_MAX_LENGTH = 140;

const ACTIVITY_TYPES: ReadonlySet<ActivityType> = new Set([
    "mention",
    "reply",
    "friend_request",
    "group_added",
    "missed_call",
]);

export type ActivitySource =
    | "mention_message"
    | "reply_message"
    | "friend_request"
    | "group_added"
    | "missed_call";

const ACTIVITY_SOURCES: ReadonlySet<ActivitySource> = new Set([
    "mention_message",
    "reply_message",
    "friend_request",
    "group_added",
    "missed_call",
]);

const CANDIDATE_PROJECTION =
    "_id recipient actor type room message friendship callType createdAt readAt";

export interface RecordActivityInput {
    recipient: string;
    actor: string;
    type: ActivityType;
    room?: string | null;
    message?: string | null;
    friendship?: string | null;
    callType?: "audio" | "video" | null;
    dedupeKey: string;
    source: ActivitySource;
    sourceId: string;
}

export interface ActivityCandidate {
    _id: Types.ObjectId;
    recipient: Types.ObjectId;
    actor: Types.ObjectId;
    type: ActivityType;
    room: Types.ObjectId | null;
    message: Types.ObjectId | null;
    friendship: Types.ObjectId | null;
    callType: "audio" | "video" | null;
    createdAt: Date;
    readAt: Date | null;
}

export type RecordActivityResult =
    | { status: "created"; activity: ActivityCandidate }
    | { status: "deduped" }
    | { status: "failed" };

interface RoomLean {
    _id: Types.ObjectId;
    type: "group" | "direct";
    name?: string;
    avatar?: string;
    participants?: Types.ObjectId[];
}

interface MessageMetaLean {
    _id: Types.ObjectId;
    room: Types.ObjectId;
    sender?: Types.ObjectId | null;
    type?: "text" | "system";
    deleted?: boolean;
    deletedFor?: Types.ObjectId[];
    createdAt?: Date;
}

interface MessageContentLean {
    _id: Types.ObjectId;
    content?: string | null;
}

interface FriendshipLean {
    _id: Types.ObjectId;
    requester: Types.ObjectId;
    recipient: Types.ObjectId;
    status: "pending" | "accepted";
}

interface UserPublicLean {
    _id: Types.ObjectId;
    name: string;
    publicId: string;
    avatar?: string;
    status?: string;
    country?: string;
}

interface ResolvedActivityRoom {
    id: string;
    type: "group" | "direct";
    name: string;
    avatar: string;
    otherUser?: PublicUserPayload | null;
}

interface AuthorizedCandidate {
    candidate: ActivityCandidate;
    actor: PublicUserPayload;
    room: ResolvedActivityRoom | null;
    target: ActivityTargetPayload;
    needsPreview: boolean;
}

interface CursorPosition {
    createdAt: Date;
    id: Types.ObjectId;
}

const RETRYABLE_ERROR_NAMES: ReadonlySet<string> = new Set([
    "MongoNetworkError",
    "MongoNetworkTimeoutError",
    "MongoServerSelectionError",
    "MongoPoolClearedError",
    "MongoNotConnectedError",
    "MongoTopologyClosedError",
    "MongoWaitQueueTimeoutError",
]);

const RETRYABLE_ERROR_CODES: ReadonlySet<number | string> = new Set([
    6, 7, 89, 91, 112, 189, 262, 9001, 10107, 11600, 11602, 13435, 13436,
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNREFUSED",
    "EPIPE",
    "ENOTFOUND",
    "EAI_AGAIN",
]);

function isObjectIdString(value: unknown): value is string {
    return typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);
}

function isDuplicateKeyError(error: unknown): boolean {
    return (
        !!error &&
        typeof error === "object" &&
        (error as { code?: unknown }).code === 11000
    );
}

function isRetryableActivityWriteError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    if (isDuplicateKeyError(error)) return false;
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string" && RETRYABLE_ERROR_NAMES.has(name)) {
        return true;
    }
    const code = (error as { code?: unknown }).code;
    if (
        typeof code === "number" &&
        RETRYABLE_ERROR_CODES.has(code)
    ) {
        return true;
    }
    if (
        typeof code === "string" &&
        RETRYABLE_ERROR_CODES.has(code)
    ) {
        return true;
    }
    return false;
}

function safeErrorIdentity(error: unknown): {
    errorName?: string;
    errorCode?: number | string;
} {
    const result: { errorName?: string; errorCode?: number | string } = {};
    if (!error || typeof error !== "object") return result;
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string" && name.length > 0) {
        result.errorName = name.slice(0, 80);
    }
    const code = (error as { code?: unknown }).code;
    if (typeof code === "number" || typeof code === "string") {
        result.errorCode =
            typeof code === "string" ? code.slice(0, 80) : code;
    }
    return result;
}

function safeActivityLogFields(target: {
    type?: unknown;
    source?: unknown;
    sourceId?: unknown;
}): Record<string, unknown> {
    const fields: Record<string, unknown> = {};
    if (
        typeof target.type === "string" &&
        ACTIVITY_TYPES.has(target.type as ActivityType)
    ) {
        fields.activityType = target.type;
    }
    if (
        typeof target.source === "string" &&
        ACTIVITY_SOURCES.has(target.source as ActivitySource)
    ) {
        fields.source = target.source;
    }
    if (
        typeof target.sourceId === "string" &&
        target.sourceId.length > 0 &&
        target.sourceId.length <= 160
    ) {
        fields.sourceId = target.sourceId;
    }
    return fields;
}

function validateRecordInput(input: RecordActivityInput): boolean {
    if (
        !ACTIVITY_TYPES.has(input.type) ||
        !ACTIVITY_SOURCES.has(input.source) ||
        typeof input.sourceId !== "string" ||
        input.sourceId.length === 0 ||
        typeof input.dedupeKey !== "string" ||
        input.dedupeKey.length === 0 ||
        input.dedupeKey.length > 160 ||
        !isObjectIdString(input.recipient) ||
        !isObjectIdString(input.actor)
    ) {
        return false;
    }

    const room = input.room ?? null;
    const message = input.message ?? null;
    const friendship = input.friendship ?? null;
    const callType = input.callType ?? null;

    if (room !== null && !isObjectIdString(room)) return false;
    if (message !== null && !isObjectIdString(message)) return false;
    if (friendship !== null && !isObjectIdString(friendship)) return false;
    if (callType !== null && callType !== "audio" && callType !== "video") {
        return false;
    }

    switch (input.type) {
        case "mention":
        case "reply":
            return room !== null && message !== null && friendship === null && callType === null;
        case "friend_request":
            return friendship !== null && room === null && message === null && callType === null;
        case "group_added":
            return room !== null && message === null && friendship === null && callType === null;
        case "missed_call":
            return room !== null && message === null && friendship === null && callType !== null;
        default:
            return false;
    }
}

function docToCandidate(doc: IActivity): ActivityCandidate {
    return {
        _id: doc._id as Types.ObjectId,
        recipient: doc.recipient as unknown as Types.ObjectId,
        actor: doc.actor as unknown as Types.ObjectId,
        type: doc.type,
        room: (doc.room as unknown as Types.ObjectId | null) ?? null,
        message: (doc.message as unknown as Types.ObjectId | null) ?? null,
        friendship: (doc.friendship as unknown as Types.ObjectId | null) ?? null,
        callType: doc.callType ?? null,
        createdAt: doc.createdAt,
        readAt: doc.readAt ?? null,
    };
}

interface ActivityBatchOptions {
    unreadOnly: boolean;
    cutoff: Date;
    cursor: CursorPosition | null;
    limit: number;
    projection?: string;
}

async function fetchActivityBatch(
    recipientId: string,
    opts: ActivityBatchOptions,
): Promise<ActivityCandidate[]> {
    const projection = opts.projection ?? CANDIDATE_PROJECTION;
    const run = (filter: Record<string, unknown>) =>
        Activity.find(filter)
            .select(projection)
            .sort({ createdAt: -1, _id: -1 })
            .limit(opts.limit)
            .lean<ActivityCandidate[]>();

    const scope = (extra: Record<string, unknown>): Record<string, unknown> => ({
        recipient: recipientId,
        ...(opts.unreadOnly ? { readAt: null } : {}),
        ...extra,
    });

    if (!opts.cursor) {
        return run(scope({ createdAt: { $gte: opts.cutoff } }));
    }

    if (opts.cursor.createdAt.getTime() < opts.cutoff.getTime()) {
        return [];
    }

    const [olderRows, tieRows] = await Promise.all([
        run(
            scope({
                createdAt: {
                    $gte: opts.cutoff,
                    $lt: opts.cursor.createdAt,
                },
            }),
        ),
        run(
            scope({
                createdAt: opts.cursor.createdAt,
                _id: { $lt: opts.cursor.id },
            }),
        ),
    ]);

    const merged: ActivityCandidate[] = [];
    let olderIndex = 0;
    let tieIndex = 0;
    while (
        merged.length < opts.limit &&
        (olderIndex < olderRows.length || tieIndex < tieRows.length)
    ) {
        const older = olderRows[olderIndex];
        const tie = tieRows[tieIndex];
        let pickOlder: boolean;
        if (!tie) {
            pickOlder = true;
        } else if (!older) {
            pickOlder = false;
        } else {
            const timeDiff = older.createdAt.getTime() - tie.createdAt.getTime();
            if (timeDiff !== 0) {
                pickOlder = timeDiff > 0;
            } else {
                pickOlder = String(older._id) > String(tie._id);
            }
        }
        if (pickOlder) {
            merged.push(older);
            olderIndex += 1;
        } else {
            merged.push(tie);
            tieIndex += 1;
        }
    }
    return merged;
}

export async function recordActivity(
    input: RecordActivityInput,
): Promise<RecordActivityResult> {
    const logFields = safeActivityLogFields(input);
    if (!validateRecordInput(input)) {
        activityLogger.error(
            {
                ...logFields,
                attempts: 1,
                maxAttempts: 2,
                retryOutcome: "non_retryable",
                outcome: "failed",
            },
            "activity_write_failed",
        );
        return { status: "failed" };
    }

    const data = {
        recipient: new Types.ObjectId(input.recipient),
        actor: new Types.ObjectId(input.actor),
        type: input.type,
        room: input.room ? new Types.ObjectId(input.room) : null,
        message: input.message ? new Types.ObjectId(input.message) : null,
        friendship: input.friendship
            ? new Types.ObjectId(input.friendship)
            : null,
        callType: input.callType ?? null,
        dedupeKey: input.dedupeKey,
        readAt: null,
    };

    let attempt = 1;
    for (;;) {
        try {
            const doc = await Activity.create(data);
            if (attempt === 2) {
                activityLogger.info(
                    {
                        ...logFields,
                        attempts: 2,
                        maxAttempts: 2,
                        retryOutcome: "succeeded",
                    },
                    "activity_write_recovered",
                );
            }
            return { status: "created", activity: docToCandidate(doc) };
        } catch (error) {
            const errorFields = safeErrorIdentity(error);
            if (isDuplicateKeyError(error)) {
                activityLogger.info(
                    {
                        ...logFields,
                        attempt,
                        outcome: "deduped",
                        ...errorFields,
                    },
                    "activity_write_duplicate",
                );
                return { status: "deduped" };
            }

            if (attempt === 1 && isRetryableActivityWriteError(error)) {
                activityLogger.warn(
                    {
                        ...logFields,
                        attempt: 1,
                        maxAttempts: 2,
                        ...errorFields,
                    },
                    "activity_write_retry",
                );
                attempt = 2;
                continue;
            }

            activityLogger.error(
                {
                    ...logFields,
                    attempts: attempt,
                    maxAttempts: 2,
                    retryOutcome:
                        attempt === 2 ? "failed" : "non_retryable",
                    outcome: "failed",
                    ...errorFields,
                },
                "activity_write_failed",
            );
            return { status: "failed" };
        }
    }
}

function toPublicUserPayload(user: UserPublicLean): PublicUserPayload {
    return {
        _id: String(user._id),
        name: user.name ?? "",
        publicId: user.publicId ?? "",
        avatar: user.avatar || "",
        status: user.status || "",
        country: user.country || "",
    };
}

function resolveRoomPayload(
    room: RoomLean,
    recipientId: string,
    userMap: Map<string, UserPublicLean>,
    blockedSet: Set<string>,
): ResolvedActivityRoom | null {
    if (room.type === "direct") {
        const otherId = (room.participants ?? [])
            .map((p) => String(p))
            .find((id) => id !== recipientId);
        if (!otherId) return null;
        if (blockedSet.has(otherId)) return null;
        const otherUserDoc = userMap.get(otherId);
        if (!otherUserDoc) return null;
        const otherUser = toPublicUserPayload(otherUserDoc);
        return {
            id: String(room._id),
            type: "direct",
            name: otherUser.name || room.name || "",
            avatar: otherUser.avatar || room.avatar || "",
            otherUser,
        };
    }

    return {
        id: String(room._id),
        type: "group",
        name: room.name || "",
        avatar: room.avatar || "",
    };
}

async function authorizeCandidates(
    candidates: ActivityCandidate[],
    recipientId: string,
): Promise<AuthorizedCandidate[]> {
    const scoped = candidates.filter(
        (candidate) => String(candidate.recipient) === recipientId,
    );
    if (scoped.length === 0) return [];

    const roomIds = new Set<string>();
    const messageIds = new Set<string>();
    const friendshipIds = new Set<string>();
    const actorIds = new Set<string>();

    for (const candidate of scoped) {
        if (candidate.room) roomIds.add(String(candidate.room));
        if (candidate.message) messageIds.add(String(candidate.message));
        if (candidate.friendship) {
            friendshipIds.add(String(candidate.friendship));
        }
        if (candidate.actor) actorIds.add(String(candidate.actor));
    }

    const [rooms, messagesMeta, friendships, recipientDoc] =
        await Promise.all([
            roomIds.size > 0
                ? Room.find({ _id: { $in: Array.from(roomIds) } })
                      .select("type name avatar participants")
                      .lean<RoomLean[]>()
                : Promise.resolve<RoomLean[]>([]),
            messageIds.size > 0
                ? Message.find({ _id: { $in: Array.from(messageIds) } })
                      .select(
                          "_id room sender type deleted deletedFor createdAt",
                      )
                      .lean<MessageMetaLean[]>()
                : Promise.resolve<MessageMetaLean[]>([]),
            friendshipIds.size > 0
                ? Friendship.find({
                      _id: { $in: Array.from(friendshipIds) },
                  })
                      .select("requester recipient status")
                      .lean<FriendshipLean[]>()
                : Promise.resolve<FriendshipLean[]>([]),
            User.findById(recipientId)
                .select("blockedUsers")
                .lean<{ blockedUsers?: Types.ObjectId[] } | null>(),
        ]);

    const roomMap = new Map(rooms.map((room) => [String(room._id), room]));
    const messageMap = new Map(
        messagesMeta.map((message) => [String(message._id), message]),
    );
    const friendshipMap = new Map(
        friendships.map((friendship) => [String(friendship._id), friendship]),
    );

    const userIds = new Set<string>(actorIds);
    for (const room of rooms) {
        if (room.type !== "direct") continue;
        for (const participant of room.participants ?? []) {
            const participantId = String(participant);
            if (participantId !== recipientId) {
                userIds.add(participantId);
            }
        }
    }

    const [users, blockingUsers] = await Promise.all([
        userIds.size > 0
            ? User.find({ _id: { $in: Array.from(userIds) } })
                  .select(PUBLIC_USER_SELECT)
                  .lean<UserPublicLean[]>()
            : Promise.resolve<UserPublicLean[]>([]),
        userIds.size > 0
            ? User.find({
                  _id: { $in: Array.from(userIds) },
                  blockedUsers: recipientId,
              })
                  .select("_id")
                  .lean<{ _id: Types.ObjectId }[]>()
            : Promise.resolve<{ _id: Types.ObjectId }[]>([]),
    ]);

    const userMap = new Map(users.map((user) => [String(user._id), user]));
    const blockedSet = new Set<string>();
    for (const blocked of recipientDoc?.blockedUsers ?? []) {
        blockedSet.add(String(blocked));
    }
    for (const blocking of blockingUsers) {
        blockedSet.add(String(blocking._id));
    }

    const authorized: AuthorizedCandidate[] = [];

    for (const candidate of scoped) {
        if (!candidate.actor) continue;
        const actorId = String(candidate.actor);
        const actorDoc = userMap.get(actorId);
        if (!actorDoc) continue;

        let room: ResolvedActivityRoom | null = null;
        let target: ActivityTargetPayload | null = null;
        let needsPreview = false;

        switch (candidate.type) {
            case "mention":
            case "reply": {
                if (!candidate.room || !candidate.message) continue;
                const meta = messageMap.get(String(candidate.message));
                if (!meta) continue;
                if (String(meta.room) !== String(candidate.room)) continue;
                if (meta.type === "system") continue;
                if (meta.deleted === true) continue;
                if (
                    (meta.deletedFor ?? []).some(
                        (id) => String(id) === recipientId,
                    )
                ) {
                    continue;
                }
                const roomDoc = roomMap.get(String(candidate.room));
                if (!roomDoc) continue;
                if (
                    !(roomDoc.participants ?? []).some(
                        (p) => String(p) === recipientId,
                    )
                ) {
                    continue;
                }
                const resolvedRoom = resolveRoomPayload(
                    roomDoc,
                    recipientId,
                    userMap,
                    blockedSet,
                );
                if (!resolvedRoom) continue;
                room = resolvedRoom;
                target = {
                    kind: "message",
                    roomId: String(roomDoc._id),
                    messageId: String(candidate.message),
                };
                needsPreview = true;
                break;
            }
            case "friend_request": {
                if (!candidate.friendship) continue;
                const friendship = friendshipMap.get(
                    String(candidate.friendship),
                );
                if (!friendship) continue;
                if (String(friendship.recipient) !== recipientId) continue;
                if (String(friendship.requester) !== actorId) continue;
                if (blockedSet.has(actorId)) continue;
                room = null;
                target =
                    friendship.status === "pending"
                        ? { kind: "friends", tab: "incoming" }
                        : { kind: "friends", tab: null };
                break;
            }
            case "group_added": {
                if (!candidate.room) continue;
                const roomDoc = roomMap.get(String(candidate.room));
                if (!roomDoc || roomDoc.type !== "group") continue;
                if (
                    !(roomDoc.participants ?? []).some(
                        (p) => String(p) === recipientId,
                    )
                ) {
                    continue;
                }
                const resolvedRoom = resolveRoomPayload(
                    roomDoc,
                    recipientId,
                    userMap,
                    blockedSet,
                );
                if (!resolvedRoom) continue;
                room = resolvedRoom;
                target = { kind: "room", roomId: String(roomDoc._id) };
                break;
            }
            case "missed_call": {
                if (!candidate.room) continue;
                if (
                    candidate.callType !== "audio" &&
                    candidate.callType !== "video"
                ) {
                    continue;
                }
                const roomDoc = roomMap.get(String(candidate.room));
                if (!roomDoc || roomDoc.type !== "direct") continue;
                if (
                    !(roomDoc.participants ?? []).some(
                        (p) => String(p) === recipientId,
                    )
                ) {
                    continue;
                }
                const resolvedRoom = resolveRoomPayload(
                    roomDoc,
                    recipientId,
                    userMap,
                    blockedSet,
                );
                if (!resolvedRoom) continue;
                room = resolvedRoom;
                target = { kind: "room", roomId: String(roomDoc._id) };
                break;
            }
            default:
                continue;
        }

        if (!target) continue;
        authorized.push({
            candidate,
            actor: toPublicUserPayload(actorDoc),
            room,
            target,
            needsPreview,
        });
    }

    return authorized;
}

function truncatePreview(content: string): string {
    if (content.length > PREVIEW_MAX_LENGTH) {
        return `${content.slice(0, PREVIEW_MAX_LENGTH - 3)}...`;
    }
    return content;
}

async function hydrateAuthorizedCandidates(
    authorized: AuthorizedCandidate[],
): Promise<ActivityItemPayload[]> {
    if (authorized.length === 0) return [];

    const messageIds = Array.from(
        new Set(
            authorized
                .filter(
                    (entry) =>
                        entry.needsPreview && entry.candidate.message,
                )
                .map((entry) => String(entry.candidate.message)),
        ),
    );

    const contentMap = new Map<string, string>();
    if (messageIds.length > 0) {
        const contentDocs = await Message.find({
            _id: { $in: messageIds },
        })
            .select("_id content")
            .lean<MessageContentLean[]>();
        for (const doc of contentDocs) {
            contentMap.set(
                String(doc._id),
                typeof doc.content === "string" ? doc.content : "",
            );
        }
    }

    const items: ActivityItemPayload[] = [];
    for (const entry of authorized) {
        const candidate = entry.candidate;
        let preview: string | undefined;
        if (entry.needsPreview) {
            const messageId = String(candidate.message);
            if (!contentMap.has(messageId)) continue;
            preview = truncatePreview(contentMap.get(messageId) ?? "");
        }

        const item: ActivityItemPayload = {
            id: String(candidate._id),
            type: candidate.type,
            createdAt: candidate.createdAt.toISOString(),
            readAt: candidate.readAt
                ? candidate.readAt.toISOString()
                : null,
            actor: entry.actor,
            room: entry.room,
            target: entry.target,
        };
        if (preview !== undefined) item.preview = preview;
        if (candidate.type === "missed_call" && candidate.callType) {
            item.callType = candidate.callType;
        }
        items.push(item);
    }

    return items;
}

export async function resolveActivityItems(
    candidates: ActivityCandidate[],
    recipientId: string,
): Promise<ActivityItemPayload[]> {
    const authorized = await authorizeCandidates(candidates, recipientId);
    return hydrateAuthorizedCandidates(authorized);
}

export async function emitActivityNew(
    io: SocketIOServer | null | undefined,
    activity: ActivityCandidate,
    meta?: { source?: ActivitySource; sourceId?: string },
): Promise<void> {
    if (!io) return;
    try {
        const recipientId = String(activity.recipient);
        const authorized = await authorizeCandidates([activity], recipientId);
        if (authorized.length === 0) return;
        const items = await hydrateAuthorizedCandidates(authorized);
        const item = items[0];
        if (!item) return;
        await emitToUser(io, recipientId, "activity:new", item);
    } catch (error) {
        activityLogger.error(
            {
                ...safeActivityLogFields({
                    type: activity.type,
                    source: meta?.source,
                    sourceId: meta?.sourceId,
                }),
                outcome: "emit_failed",
                ...safeErrorIdentity(error),
            },
            "activity_emit_failed",
        );
    }
}

export async function emitActivityRead(
    io: SocketIOServer | null | undefined,
    recipientId: string,
    payload: ActivityReadPayload,
): Promise<void> {
    if (!io) return;
    try {
        await emitToUser(io, recipientId, "activity:read", payload);
    } catch (error) {
        activityLogger.error(
            {
                outcome: "read_emit_failed",
                ...safeErrorIdentity(error),
            },
            "activity_emit_failed",
        );
    }
}

export async function recordAndEmitActivity(
    io: SocketIOServer | null | undefined,
    input: RecordActivityInput,
): Promise<RecordActivityResult> {
    let result: RecordActivityResult;
    try {
        result = await recordActivity(input);
    } catch (error) {
        activityLogger.error(
            {
                ...safeActivityLogFields(input),
                attempts: 1,
                maxAttempts: 2,
                retryOutcome: "non_retryable",
                outcome: "failed",
                ...safeErrorIdentity(error),
            },
            "activity_write_failed",
        );
        return { status: "failed" };
    }

    if (result.status === "created") {
        await emitActivityNew(io, result.activity, {
            source: input.source,
            sourceId: input.sourceId,
        });
    }
    return result;
}

export async function getUnreadCount(
    recipientId: string,
    now: Date = new Date(),
): Promise<ActivityUnreadCountPayload> {
    const cutoff = new Date(now.getTime() - ACTIVITY_RETENTION_MS);
    let processed = 0;
    let count = 0;
    let after: CursorPosition | null = null;

    while (processed < UNREAD_CANDIDATE_CAP) {
        const batchSize = Math.min(
            UNREAD_BATCH_SIZE,
            UNREAD_CANDIDATE_CAP - processed,
        );
        const rows = await fetchActivityBatch(recipientId, {
            unreadOnly: true,
            cutoff,
            cursor: after,
            limit: batchSize,
        });

        if (rows.length === 0) {
            return { unreadCount: count, unreadCountComplete: true };
        }

        const authorized = await authorizeCandidates(rows, recipientId);
        count += authorized.length;
        processed += rows.length;

        const last = rows[rows.length - 1];
        after = { createdAt: last.createdAt, id: last._id };

        if (rows.length < batchSize) {
            return { unreadCount: count, unreadCountComplete: true };
        }
    }

    const lookahead = await fetchActivityBatch(recipientId, {
        unreadOnly: true,
        cutoff,
        cursor: after,
        limit: 1,
        projection: "_id",
    });
    return {
        unreadCount: count,
        unreadCountComplete: lookahead.length === 0,
    };
}

export function encodeActivityCursor(
    createdAt: Date,
    id: Types.ObjectId | string,
): string {
    return Buffer.from(
        `${createdAt.toISOString()}|${String(id)}`,
        "utf8",
    ).toString("base64url");
}

export function decodeActivityCursor(cursor: string): CursorPosition {
    if (
        typeof cursor !== "string" ||
        cursor.length === 0 ||
        cursor.length > 200 ||
        !/^[A-Za-z0-9_-]+$/.test(cursor)
    ) {
        throw new ValidationError("Invalid cursor.");
    }
    let decoded: string;
    try {
        decoded = Buffer.from(cursor, "base64url").toString("utf8");
    } catch {
        throw new ValidationError("Invalid cursor.");
    }
    const parts = decoded.split("|");
    if (parts.length !== 2) {
        throw new ValidationError("Invalid cursor.");
    }
    const [timestamp, id] = parts;
    if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp) ||
        !isObjectIdString(id)
    ) {
        throw new ValidationError("Invalid cursor.");
    }
    const createdAt = new Date(timestamp);
    if (Number.isNaN(createdAt.getTime())) {
        throw new ValidationError("Invalid cursor.");
    }
    return { createdAt, id: new Types.ObjectId(id) };
}

export interface ListActivityOptions {
    limit: number;
    filter: "all" | "unread";
    cursor?: string;
}

export async function listActivity(
    recipientId: string,
    opts: ListActivityOptions,
    now: Date = new Date(),
): Promise<ActivityPagePayload> {
    const cutoff = new Date(now.getTime() - ACTIVITY_RETENTION_MS);
    const initialCursor =
        opts.cursor !== undefined ? decodeActivityCursor(opts.cursor) : null;

    const unreadOnly = opts.filter === "unread";

    const items: ActivityItemPayload[] = [];
    let after: CursorPosition | null = initialCursor;
    let lastConsumed: CursorPosition | null = null;
    let nextCursor: string | null = null;
    let filled = false;
    let exhausted = false;

    for (let batchIndex = 0; batchIndex < LIST_MAX_BATCHES; batchIndex++) {
        const remainingSlots = opts.limit - items.length;
        if (remainingSlots <= 0) {
            filled = true;
            break;
        }

        const rows = await fetchActivityBatch(recipientId, {
            unreadOnly,
            cutoff,
            cursor: after,
            limit: opts.limit,
        });

        if (rows.length === 0) {
            exhausted = true;
            break;
        }

        const authorized = await authorizeCandidates(rows, recipientId);
        const authorizedById = new Map(
            authorized.map((entry) => [String(entry.candidate._id), entry]),
        );

        const collected: AuthorizedCandidate[] = [];
        let stopBatch = false;

        for (const row of rows) {
            lastConsumed = { createdAt: row.createdAt, id: row._id };
            const entry = authorizedById.get(String(row._id));
            if (!entry) continue;
            collected.push(entry);
            if (collected.length >= remainingSlots) {
                filled = true;
                stopBatch = true;
                break;
            }
        }

        if (collected.length > 0) {
            const hydrated = await hydrateAuthorizedCandidates(collected);
            items.push(...hydrated);
        }

        if (stopBatch) break;

        if (rows.length < opts.limit) {
            exhausted = true;
            break;
        }

        const lastRow = rows[rows.length - 1];
        after = { createdAt: lastRow.createdAt, id: lastRow._id };
    }

    if (filled) {
        nextCursor = lastConsumed
            ? encodeActivityCursor(lastConsumed.createdAt, lastConsumed.id)
            : null;
    } else if (!exhausted) {
        nextCursor =
            lastConsumed && after
                ? encodeActivityCursor(after.createdAt, after.id)
                : null;
    }

    const unread = await getUnreadCount(recipientId, now);
    return {
        items,
        nextCursor,
        ...unread,
    };
}

export async function markActivityReadForUser(
    recipientId: string,
    input: { ids: string[] } | { all: true },
    now: Date = new Date(),
): Promise<ActivityReadPayload> {
    if ("all" in input) {
        const through = now;
        await Activity.updateMany(
            {
                recipient: recipientId,
                readAt: null,
                createdAt: { $lte: through },
            },
            { $set: { readAt: through } },
        );
        const unread = await getUnreadCount(recipientId, now);
        return { through: through.toISOString(), ...unread };
    }

    const updatedIds: string[] = [];
    for (const id of input.ids) {
        const updated = await Activity.findOneAndUpdate(
            { _id: id, recipient: recipientId, readAt: null },
            { $set: { readAt: now } },
            { new: true },
        )
            .select("_id")
            .lean();
        if (updated) updatedIds.push(id);
    }
    const unread = await getUnreadCount(recipientId, now);
    return { ids: updatedIds, ...unread };
}

async function runCleanup(
    operation: string,
    action: () => Promise<unknown>,
): Promise<void> {
    try {
        await action();
    } catch (error) {
        activityLogger.error(
            {
                operation,
                ...safeErrorIdentity(error),
            },
            "activity_cleanup_failed",
        );
    }
}

export async function cleanupActivityForUser(userId: string): Promise<void> {
    await runCleanup("user", () =>
        Activity.deleteMany({
            $or: [{ recipient: userId }, { actor: userId }],
        }),
    );
}

export async function cleanupActivityForRoom(roomId: string): Promise<void> {
    await runCleanup("room", () =>
        Activity.deleteMany({ room: roomId }),
    );
}

export async function cleanupActivityForRoomMember(
    roomId: string,
    userId: string,
): Promise<void> {
    await runCleanup("room_member", () =>
        Activity.deleteMany({
            recipient: userId,
            room: roomId,
            type: { $ne: "group_added" },
        }),
    );
}

export async function cleanupActivityForRoomRecipient(
    roomId: string,
    userId: string,
): Promise<void> {
    await runCleanup("room_recipient", () =>
        Activity.deleteMany({
            recipient: userId,
            room: roomId,
        }),
    );
}

export async function cleanupActivityForFriendship(
    friendshipId: string,
): Promise<void> {
    await runCleanup("friendship", () =>
        Activity.deleteMany({ friendship: friendshipId }),
    );
}

export async function cleanupActivitiesForFriendships(
    friendshipIds: string[],
): Promise<void> {
    if (friendshipIds.length === 0) return;
    await runCleanup("friendships", () =>
        Activity.deleteMany({ friendship: { $in: friendshipIds } }),
    );
}

export interface MessageActivityHookInput {
    io: SocketIOServer | null | undefined;
    actorId: string;
    roomId: string;
    messageId: string;
    mentions: string[];
    parentAuthorId?: string | null;
}

export async function recordMessageActivities(
    input: MessageActivityHookInput,
): Promise<void> {
    try {
        const room = await Room.findById(input.roomId)
            .select("type participants")
            .lean<{ type: "group" | "direct"; participants?: Types.ObjectId[] } | null>();
        if (!room) return;

        const participantIds = new Set(
            (room.participants ?? []).map((p) => String(p)),
        );

        const mentionRecipients: string[] = [];
        if (room.type === "group" && input.mentions.length > 0) {
            const uniqueMentions = Array.from(
                new Set(input.mentions.map(String)),
            ).filter(
                (id) =>
                    id !== input.actorId && participantIds.has(id),
            );
            if (uniqueMentions.length > 0) {
                const blockedUsers = await User.find({
                    _id: { $in: uniqueMentions },
                    blockedUsers: input.actorId,
                })
                    .select("_id")
                    .lean<{ _id: Types.ObjectId }[]>();
                const blockedSet = new Set(
                    blockedUsers.map((user) => String(user._id)),
                );
                for (const recipientId of uniqueMentions) {
                    if (!blockedSet.has(recipientId)) {
                        mentionRecipients.push(recipientId);
                    }
                }
            }
        }

        for (const recipientId of mentionRecipients) {
            await recordAndEmitActivity(input.io, {
                recipient: recipientId,
                actor: input.actorId,
                type: "mention",
                room: input.roomId,
                message: input.messageId,
                dedupeKey: `mention:${input.messageId}`,
                source: "mention_message",
                sourceId: input.messageId,
            });
        }

        const parentAuthorId = input.parentAuthorId ?? null;
        if (
            parentAuthorId &&
            parentAuthorId !== input.actorId &&
            !mentionRecipients.includes(parentAuthorId)
        ) {
            if (!(await areUsersBlocked(input.actorId, parentAuthorId))) {
                await recordAndEmitActivity(input.io, {
                    recipient: parentAuthorId,
                    actor: input.actorId,
                    type: "reply",
                    room: input.roomId,
                    message: input.messageId,
                    dedupeKey: `reply:${input.messageId}`,
                    source: "reply_message",
                    sourceId: input.messageId,
                });
            }
        }
    } catch (error) {
        activityLogger.error(
            {
                operation: "message_hook",
                ...safeErrorIdentity(error),
            },
            "activity_hook_failed",
        );
    }
}
