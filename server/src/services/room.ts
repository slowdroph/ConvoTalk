import mongoose from "mongoose";
import type {
    DiscoverActivityWindow,
    DiscoverMode,
    GroupSort,
    JoinPublicGroupPayload,
    PublicGroupPayload,
    PublicGroupPreviewPayload,
    PublicGroupsPagePayload,
} from "../../../shared/types";
import Room from "../models/Room";
import User from "../models/User";
import Message from "../models/Message";
import { emitSystemMessage } from "./systemMessages";
import { getOnlineUserIds } from "../socket/onlineUsers";
import { escapeRegex } from "../utils/regex";
import cloudinary from "../config/cloudinary";
import { getSocketIO } from "../config/io";
import { isRoomCreator, isRoomCreatorOrAdmin } from "../utils/roomAuth";
import {
    deleteCloudinaryAttachments,
    cloudinaryPublicIdFromUrl,
} from "./cloudinary";
import {
    BadRequestError,
    ForbiddenError,
    NotFoundError,
} from "../utils/errors";
import { logger } from "../config/logger";
import { invalidateRoom } from "../socket/roomCache";
import { PUBLIC_USER_SELECT, SENDER_USER_SELECT } from "../constants";
import { areUsersBlocked } from "../utils/blocked";
import {
    defaultConversationPreferences,
    deleteRoomPreferences,
    deleteUserRoomPreference,
    getPreferencesForRooms,
} from "./conversationPreference";
import { removeUserFromRoomRealtime } from "../utils/socket";
import type { ConversationRemovedReason } from "../../../shared/types";
import {
    cleanupActivityForRoom,
    cleanupActivityForRoomMember,
    cleanupActivityForRoomRecipient,
    recordAndEmitActivity,
} from "./activity";

const GROUP_PHOTO_FOLDER = "chat_app_groupPhoto";

function broadcastRoomUpdated(roomId: string, payload: unknown): void {
    getSocketIO()?.to(roomId).emit("room_updated", payload);
}

async function cleanupParticipantAccess(
    roomId: string,
    userId: string,
    reason: ConversationRemovedReason,
): Promise<void> {
    try {
        await deleteUserRoomPreference(userId, roomId);
    } catch (error) {
        logger.error(
            { roomId, userId, error },
            "failed to delete conversation preference",
        );
    }
    await removeUserFromRoomRealtime(getSocketIO(), userId, roomId, reason);
    if (reason === "left" || reason === "removed") {
        await cleanupActivityForRoomMember(roomId, userId);
    } else if (reason === "deleted") {
        await cleanupActivityForRoomRecipient(roomId, userId);
    }
}

async function cleanupPermanentRoomPreferences(roomId: string): Promise<void> {
    try {
        await deleteRoomPreferences(roomId);
    } catch (error) {
        logger.error({ roomId, error }, "failed to delete room preferences");
    }
}

export async function getRoomsWithMeta(userId: string) {
    const userObjId = new mongoose.Types.ObjectId(userId);

    const me = await User.findById(userId).select("blockedUsers").lean();
    const blocked = new Set(
        (me?.blockedUsers ?? []).map((id) => id.toString()),
    );

    const rooms = await Room.find({ participants: userId })
        .sort({ lastMessageAt: -1, createdAt: -1 })
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    const visibleRooms = rooms.filter((r) => {
        if (r.type !== "direct") return true;
        const other = (r.participants ?? []).find(
            (p) => p._id.toString() !== userId.toString(),
        );
        if (!other) return true;
        return !blocked.has(other._id.toString());
    });

    const roomIds = visibleRooms.map((r) => r._id);
    const preferencesByRoom = await getPreferencesForRooms(userId, roomIds);
    let unreadAgg: { _id: mongoose.Types.ObjectId; count: number }[] = [];
    let mentionAgg: { _id: mongoose.Types.ObjectId; count: number }[] = [];
    if (roomIds.length > 0) {
        const agg = await Message.aggregate([
            {
                $match: {
                    room: { $in: roomIds },
                    sender: { $ne: userObjId },
                    type: { $ne: "system" },
                    deleted: { $ne: true },
                    deletedFor: { $ne: userObjId },
                },
            },
            {
                $lookup: {
                    from: "rooms",
                    localField: "room",
                    foreignField: "_id",
                    as: "roomInfo",
                },
            },
            { $unwind: "$roomInfo" },
            {
                $addFields: {
                    lastRead: {
                        $ifNull: [
                            {
                                $getField: {
                                    field: userId,
                                    input: "$roomInfo.lastReadAt",
                                },
                            },
                            null,
                        ],
                    },
                    isMention: {
                        $in: [userObjId, "$mentions"],
                    },
                },
            },
            {
                $project: {
                    room: 1,
                    isUnread: {
                        $cond: {
                            if: { $eq: ["$lastRead", null] },
                            then: true,
                            else: { $gt: ["$createdAt", "$lastRead"] },
                        },
                    },
                    isMention: 1,
                },
            },
            {
                $facet: {
                    unread: [
                        { $match: { isUnread: true } },
                        { $group: { _id: "$room", count: { $sum: 1 } } },
                    ],
                    mentions: [
                        { $match: { isMention: true, isUnread: true } },
                        { $group: { _id: "$room", count: { $sum: 1 } } },
                    ],
                },
            },
        ]);
        unreadAgg = agg[0]?.unread ?? [];
        mentionAgg = agg[0]?.mentions ?? [];
    }

    const unreadMap = new Map(
        unreadAgg.map((u) => [u._id.toString(), u.count]),
    );
    const mentionMap = new Map(
        mentionAgg.map((u) => [u._id.toString(), u.count]),
    );

    let lastMsgMap = new Map<string, { content: string; createdAt: Date }>();
    if (roomIds.length > 0) {
        const lastMsgAgg = await Message.aggregate([
            { $match: { room: { $in: roomIds }, deleted: { $ne: true }, type: { $ne: "system" } } },
            { $sort: { createdAt: -1 as const } },
            { $group: { _id: "$room", content: { $first: "$content" }, createdAt: { $first: "$createdAt" } } },
        ]);
        lastMsgMap = new Map(
            lastMsgAgg.map((m) => [m._id.toString(), { content: m.content, createdAt: m.createdAt }]),
        );
    }

    return visibleRooms.map((r) => {
        const id = r._id.toString();
        const lastMsg = lastMsgMap.get(id);
        const preferenceSnapshot = preferencesByRoom.get(id);
        return {
            ...r,
            unreadCount: unreadMap.get(id) || 0,
            mentionUnreadCount: mentionMap.get(id) || 0,
            preferences:
                preferenceSnapshot?.preferences ??
                defaultConversationPreferences(),
            revision: preferenceSnapshot?.revision ?? 0,
            lastMessageAt: r.lastMessageAt || r.createdAt,
            lastMessagePreview: lastMsg?.content ?? null,
        };
    });
}

export async function createDirectRoom(myId: string, otherUserId: string) {
    if (otherUserId === myId.toString()) {
        throw new BadRequestError(
            "Cannot start a conversation with yourself.",
        );
    }

    const targetUser = await User.findById(otherUserId)
        .select("_id")
        .lean();
    if (!targetUser) {
        throw new NotFoundError("User not found.");
    }

    const isBlocked = await areUsersBlocked(myId, otherUserId);
    if (isBlocked) {
        throw new ForbiddenError(
            "Cannot start a conversation with this user.",
        );
    }

    const existing = await Room.findOne({
        type: "direct",
        participants: { $all: [myId, otherUserId], $size: 2 },
    })
        .populate("participants", PUBLIC_USER_SELECT)
        .lean();

    if (existing) {
        return { room: existing, created: false };
    }

    const room = await Room.create({
        type: "direct",
        participants: [myId, otherUserId],
        name: "",
    });

    const populated = await Room.findById(room._id)
        .populate("participants", PUBLIC_USER_SELECT)
        .lean();

    return { room: populated, created: true };
}

export async function createGroupRoom(
    creatorId: string,
    name: string,
    description: string,
    participantIds: string[],
    visibility: "private" | "public" = "private",
    interests: string[] = [],
) {
    const memberIds = Array.from(
        new Set<string>([
            creatorId.toString(),
            ...participantIds.filter(
                (id) => id !== creatorId.toString(),
            ),
        ]),
    );

    const existingUsers = await User.find({
        _id: { $in: memberIds },
    })
        .select("_id")
        .lean();
    if (existingUsers.length !== memberIds.length) {
        throw new BadRequestError("One or more users do not exist.");
    }

    const room = await Room.create({
        name,
        description: description || "",
        type: "group",
        visibility,
        interests,
        createdBy: creatorId,
        participants: memberIds,
    });

    const populated = await Room.findById(room._id)
        .populate("participants", PUBLIC_USER_SELECT)
        .lean();

    const creator = await User.findById(creatorId).select("name").lean();
    const memberNames = await User.find({ _id: { $in: memberIds } })
        .select("name")
        .lean();
    emitSystemMessage(
        room._id.toString(),
        `${creator?.name || "Someone"} created the group with ${memberNames.length} participant${memberNames.length === 1 ? "" : "s"}.`,
    );

    return populated;
}

export async function updateGroupRoom(
    roomId: string,
    myId: string,
    updates: { name?: string; description?: string; interests?: string[] },
) {
    const room = await Room.findById(roomId)
        .select("type createdBy participants admins name description interests")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError("Apenas grupos podem ser editados.");
    }

    if (
        updates.name !== undefined &&
        updates.name !== room.name &&
        !isRoomCreator(room, myId.toString())
    ) {
        throw new ForbiddenError("Apenas o criador pode renomear o grupo.");
    }
    if (
        (updates.description !== undefined || updates.interests !== undefined) &&
        !isRoomCreatorOrAdmin(room, myId.toString())
    ) {
        throw new ForbiddenError("Only the creator or admins can edit the group.");
    }

    const filteredUpdates: {
        name?: string;
        description?: string;
        interests?: string[];
    } = {};
    if (updates.name !== undefined) filteredUpdates.name = updates.name;
    if (updates.description !== undefined) filteredUpdates.description = updates.description;
    if (updates.interests !== undefined) filteredUpdates.interests = updates.interests;

    const updated = await Room.findByIdAndUpdate(roomId, filteredUpdates, {
        new: true,
        runValidators: true,
    })
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    const actor = await User.findById(myId).select("name").lean();
    if (filteredUpdates.name && filteredUpdates.name !== room.name) {
        emitSystemMessage(
            roomId,
            `${actor?.name || "Someone"} renamed the group to "${filteredUpdates.name}".`,
        );
    } else if (
        filteredUpdates.description !== undefined &&
        filteredUpdates.description !== room.description
    ) {
        emitSystemMessage(
            roomId,
            `${actor?.name || "Someone"} updated the group description.`,
        );
    }

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function updateGroupVisibility(
    roomId: string,
    myId: string,
    visibility: "private" | "public",
) {
    const room = await Room.findById(roomId)
        .select("type visibility createdBy admins participants name")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError("Apenas grupos possuem visibilidade.");
    }

    if (!isRoomCreatorOrAdmin(room, myId.toString())) {
        throw new ForbiddenError(
            "Only the creator or admins can change the visibility.",
        );
    }

    if (room.visibility === visibility) {
        return Room.findById(roomId)
            .populate("participants", PUBLIC_USER_SELECT)
            .populate("admins", PUBLIC_USER_SELECT)
            .lean();
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { visibility },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    invalidateRoom(roomId);

    const actor = await User.findById(myId).select("name").lean();
    emitSystemMessage(
        roomId,
        visibility === "public"
            ? `${actor?.name || "Someone"} made the group public. Anyone can join.`
            : `${actor?.name || "Someone"} made the group private.`,
    );

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export interface PublicRoomsQuery {
    q?: string;
    interests?: string[];
    activeWithin?: DiscoverActivityWindow;
    sort: GroupSort;
    page: number;
    limit: number;
}

const ACTIVITY_WINDOW_MS: Record<DiscoverActivityWindow, number> = {
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000,
};

const GROUP_SORT_MAP: Record<GroupSort, Record<string, 1 | -1>> = {
    active: { lastMessageAt: -1, createdAt: -1, _id: -1 },
    popular: { participantCount: -1, createdAt: -1, _id: -1 },
    new: { createdAt: -1, _id: -1 },
    name: { name: 1, _id: 1 },
};

interface PublicRoomAggregateDoc {
    _id: mongoose.Types.ObjectId;
    name?: string;
    description?: string;
    avatar?: string;
    interests?: string[];
    participantCount?: number;
    lastMessageAt?: Date | null;
    createdAt?: Date;
}

function toPublicGroupPayload(doc: PublicRoomAggregateDoc): PublicGroupPayload {
    return {
        _id: doc._id.toString(),
        name: doc.name ?? "",
        description: doc.description ?? "",
        avatar: doc.avatar ?? "",
        participantCount: doc.participantCount ?? 0,
        lastMessageAt: doc.lastMessageAt
            ? new Date(doc.lastMessageAt).toISOString()
            : null,
        createdAt: doc.createdAt
            ? new Date(doc.createdAt).toISOString()
            : new Date(0).toISOString(),
        interests: doc.interests ?? [],
    };
}

export async function getPublicRooms(
    userId: string,
    query: PublicRoomsQuery,
): Promise<PublicGroupsPagePayload> {
    const match: Record<string, unknown> = {
        visibility: "public",
        type: "group",
        participants: { $ne: new mongoose.Types.ObjectId(userId) },
    };
    const term = (query.q ?? "").trim();
    if (term) {
        const regex = new RegExp(escapeRegex(term), "i");
        match.$or = [{ name: regex }, { description: regex }];
    }

    if (query.interests?.length) {
        match.interests = { $in: query.interests };
    }

    if (query.activeWithin) {
        const cutoff = new Date(
            Date.now() - ACTIVITY_WINDOW_MS[query.activeWithin],
        );
        match.$and = [
            {
                $or: [
                    { lastMessageAt: { $gte: cutoff } },
                    { lastMessageAt: null, createdAt: { $gte: cutoff } },
                ],
            },
        ];
    }

    const hasFilters = Boolean(term || query.interests?.length || query.activeWithin);
    const mode: DiscoverMode = hasFilters ? "results" : "suggested";
    const skip = (query.page - 1) * query.limit;

    const pipeline = [
        { $match: match },
        {
            $addFields: {
                participantCount: {
                    $size: { $ifNull: ["$participants", []] },
                },
            },
        },
        { $sort: GROUP_SORT_MAP[query.sort] },
        { $skip: skip },
        { $limit: query.limit + 1 },
        {
            $project: {
                name: 1,
                description: 1,
                avatar: 1,
                interests: 1,
                participantCount: 1,
                lastMessageAt: 1,
                createdAt: 1,
            },
        },
    ];

    const aggregation = Room.aggregate<PublicRoomAggregateDoc>(pipeline);
    if (query.sort === "name") {
        aggregation.collation({ locale: "pt", strength: 1 });
    }
    const docs = await aggregation;

    const hasMore = docs.length > query.limit;
    const groups = docs.slice(0, query.limit).map(toPublicGroupPayload);

    return {
        mode,
        page: query.page,
        hasMore,
        groups,
    };
}

interface PopulatedMemberDoc {
    _id: mongoose.Types.ObjectId | string;
    name?: string;
    publicId?: string;
    avatar?: string;
    status?: string;
    country?: string;
}

interface PublicRoomPreviewDoc {
    _id: mongoose.Types.ObjectId;
    name?: string;
    description?: string;
    avatar?: string;
    interests?: string[];
    participants?: PopulatedMemberDoc[];
    lastMessageAt?: Date | null;
    createdAt?: Date;
}

export async function getPublicRoomPreview(
    roomId: string,
    viewerId: string,
): Promise<PublicGroupPreviewPayload> {
    const room = await Room.findOne({
        _id: roomId,
        type: "group",
        visibility: "public",
    })
        .select(
            "name description avatar interests participants lastMessageAt createdAt visibility type",
        )
        .populate("participants", PUBLIC_USER_SELECT)
        .lean<PublicRoomPreviewDoc>();

    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    const participants = room.participants ?? [];
    const onlineIds = new Set(getOnlineUserIds());
    const members = participants.map((member) => ({
        _id: String(member._id),
        name: member.name ?? "",
        publicId: member.publicId ?? "",
        avatar: member.avatar ?? "",
        status: member.status ?? "",
        country: member.country ?? "",
    }));

    return {
        ...toPublicGroupPayload(room as unknown as PublicRoomAggregateDoc),
        participantCount: members.length,
        isMember: members.some((member) => member._id === viewerId),
        onlineCount: members.filter((member) => onlineIds.has(member._id)).length,
        members,
    };
}

export async function joinPublicRoom(
    roomId: string,
    myId: string,
): Promise<JoinPublicGroupPayload> {
    const room = await Room.findById(roomId)
        .select("type visibility participants")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError("Apenas grupos podem ser ingressados.");
    }

    if (room.visibility !== "public") {
        throw new ForbiddenError("This group is private.");
    }

    if (
        (room.participants ?? []).some((p) => p.toString() === myId.toString())
    ) {
        const existing = await Room.findById(roomId)
            .populate("participants", PUBLIC_USER_SELECT)
            .populate("admins", PUBLIC_USER_SELECT)
            .lean();
        if (!existing) {
            throw new NotFoundError("Room not found.");
        }
        return {
            room: existing as unknown as JoinPublicGroupPayload["room"],
            alreadyMember: true,
        };
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { $addToSet: { participants: new mongoose.Types.ObjectId(myId) } },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    if (!updated) {
        throw new NotFoundError("Room not found.");
    }

    invalidateRoom(roomId);

    const actor = await User.findById(myId).select("name").lean();
    emitSystemMessage(roomId, `${actor?.name || "Someone"} joined the group.`);

    broadcastRoomUpdated(roomId, updated);
    return {
        room: updated as unknown as JoinPublicGroupPayload["room"],
        alreadyMember: false,
    };
}

export async function addMemberToRoom(roomId: string, myId: string, newMemberId: string) {
    const room = await Room.findById(roomId)
        .select("type createdBy participants admins")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError(
            "Only groups can have members added.",
        );
    }

    if (!isRoomCreatorOrAdmin(room, myId.toString())) {
        throw new ForbiddenError("Only the creator can add members.");
    }

    const targetUser = await User.findById(newMemberId)
        .select("_id")
        .lean();
    if (!targetUser) {
        throw new NotFoundError("User not found.");
    }

    if (room.participants.some((p) => p.toString() === newMemberId)) {
        throw new BadRequestError("User already belongs to the group.");
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { $addToSet: { participants: newMemberId } },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();
    invalidateRoom(roomId);

    const [actor, targetUserDoc] = await Promise.all([
        User.findById(myId).select("name").lean(),
        User.findById(newMemberId).select("name").lean(),
    ]);
    emitSystemMessage(
        roomId,
        `${actor?.name || "Someone"} added ${targetUserDoc?.name || "a new member"} to the group.`,
    );

    broadcastRoomUpdated(roomId, updated);
    try {
        await recordAndEmitActivity(getSocketIO(), {
            recipient: newMemberId,
            actor: myId,
            type: "group_added",
            room: roomId,
            dedupeKey: `group_added:${roomId}:${newMemberId}`,
            source: "group_added",
            sourceId: roomId,
        });
    } catch {
        // Activity failures must not block member addition.
    }
    return updated;
}

export async function removeMemberFromRoom(roomId: string, myId: string, removeId: string) {
    const room = await Room.findById(roomId)
        .select("type createdBy participants admins")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError(
            "Only groups can have members removed.",
        );
    }

    if (!isRoomCreatorOrAdmin(room, myId.toString())) {
        throw new ForbiddenError("Only the creator can remove members.");
    }

    if (!room.createdBy || removeId === room.createdBy.toString()) {
        throw new BadRequestError(
            "The creator cannot be removed from the group.",
        );
    }

    if (!room.participants.some((p) => p.toString() === removeId)) {
        throw new BadRequestError("User is not a member of the group.");
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { $pull: { participants: removeId, admins: removeId } },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();
    invalidateRoom(roomId);
    await cleanupParticipantAccess(roomId, removeId, "removed");

    const [actor, targetUserDoc] = await Promise.all([
        User.findById(myId).select("name").lean(),
        User.findById(removeId).select("name").lean(),
    ]);
    emitSystemMessage(
        roomId,
        `${actor?.name || "Someone"} removed ${targetUserDoc?.name || "a member"} from the group.`,
    );

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function leaveGroupRoom(roomId: string, myId: string) {
    const room = await Room.findById(roomId)
        .select("type createdBy participants admins")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError("Only groups support member removal.");
    }

    const participantIds = (room.participants ?? []).map((p) => p.toString());
    if (!participantIds.includes(myId.toString())) {
        throw new ForbiddenError("You are not a member of this group.");
    }

    const isCreator = isRoomCreator(room, myId.toString());

    if (isCreator) {
        if (participantIds.length <= 1) {
            throw new BadRequestError(
                "You are the only member. Delete the group instead of leaving.",
            );
        }
        const otherAdmins = (room.admins ?? [])
            .map((a) => a.toString())
            .filter((id) => id !== myId.toString());
        if (otherAdmins.length === 0) {
            throw new BadRequestError(
                "Promote an admin before leaving the group.",
            );
        }
        const successor = otherAdmins[0];
        const updated = await Room.findByIdAndUpdate(
            roomId,
            {
                $pull: {
                    participants: new mongoose.Types.ObjectId(myId),
                    admins: new mongoose.Types.ObjectId(myId),
                },
                $set: { createdBy: new mongoose.Types.ObjectId(successor) },
            },
            { new: true, runValidators: true },
        )
            .populate("participants", PUBLIC_USER_SELECT)
            .populate("admins", PUBLIC_USER_SELECT)
            .lean();
        invalidateRoom(roomId);
        await cleanupParticipantAccess(roomId, myId, "left");

        const [actor, successorDoc] = await Promise.all([
            User.findById(myId).select("name").lean(),
            User.findById(successor).select("name").lean(),
        ]);
        emitSystemMessage(
            roomId,
            `${actor?.name || "Someone"} left the group. ${successorDoc?.name || "an admin"} is now the creator.`,
        );

        broadcastRoomUpdated(roomId, updated);
        return updated;
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        {
            $pull: {
                participants: new mongoose.Types.ObjectId(myId),
                admins: new mongoose.Types.ObjectId(myId),
            },
        },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();
    invalidateRoom(roomId);
    await cleanupParticipantAccess(roomId, myId, "left");

    const actor = await User.findById(myId).select("name").lean();
    emitSystemMessage(roomId, `${actor?.name || "Someone"} left the group.`);

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function deleteRoomService(roomId: string, myId: string) {
    const room = await Room.findById(roomId)
        .select("type participants createdBy avatar")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (!room.participants.some((p) => p.toString() === myId.toString())) {
        throw new ForbiddenError("You are not a member of this conversation.");
    }

    if (room.type === "group" && !isRoomCreator(room, myId.toString())) {
        throw new ForbiddenError("Only the creator can delete the group.");
    }

    const io = getSocketIO();
    const participantIds = (room.participants ?? []).map((p) => p.toString());

    if (room.type === "direct") {
        const updated = await Room.findByIdAndUpdate(
            roomId,
            { $pull: { participants: myId } },
            { new: true },
        )
            .select("participants type name")
            .populate("participants", PUBLIC_USER_SELECT)
            .lean();
        invalidateRoom(roomId);

        const remainingParticipants = updated?.participants ?? [];
        if (remainingParticipants.length === 0) {
            const messages = await Message.find({ room: roomId })
                .select("attachments")
                .lean();
            await deleteCloudinaryAttachments(
                messages.flatMap((m) => m.attachments ?? []),
            );
            await Message.deleteMany({ room: roomId });
            await Room.findByIdAndDelete(roomId);
            await cleanupPermanentRoomPreferences(roomId);
            await cleanupActivityForRoom(roomId);

            if (io) {
                io.to(roomId).emit("room_deleted", roomId);
                const sockets = await io.in(roomId).fetchSockets();
                for (const s of sockets) {
                    await s.leave(roomId);
                }
                for (const participantId of participantIds) {
                    await removeUserFromRoomRealtime(
                        io,
                        participantId,
                        roomId,
                        "deleted",
                    );
                }
            }
        } else {
            await cleanupParticipantAccess(roomId, myId, "deleted");
            if (io) {
                io.to(roomId).emit("room_updated", updated);
            }
        }

        return { type: "direct" as const, remainingParticipants: remainingParticipants.length };
    }

    if (room.avatar) {
        const publicId = cloudinaryPublicIdFromUrl(
            room.avatar,
            GROUP_PHOTO_FOLDER,
        );
        if (publicId) {
            try {
                await cloudinary.uploader.destroy(publicId);
            } catch (error) {
                logger.error(
                    { publicId, error },
                    "failed to remove group avatar from Cloudinary",
                );
            }
        }
    }

    const messages = await Message.find({ room: roomId })
        .select("attachments")
        .lean();
    await deleteCloudinaryAttachments(
        messages.flatMap((m) => m.attachments ?? []),
    );

    await Message.deleteMany({ room: roomId });
    await Room.findByIdAndDelete(roomId);
    invalidateRoom(roomId);
    await cleanupPermanentRoomPreferences(roomId);
    await cleanupActivityForRoom(roomId);

    if (io) {
        io.to(roomId).emit("room_deleted", roomId);
        const sockets = await io.in(roomId).fetchSockets();
        for (const s of sockets) {
            await s.leave(roomId);
        }
        for (const participantId of participantIds) {
            await removeUserFromRoomRealtime(
                io,
                participantId,
                roomId,
                "deleted",
            );
        }
    }

    return { type: "group" as const };
}

export async function addAdminToRoom(roomId: string, myId: string, newAdminId: string) {
    const room = await Room.findById(roomId)
        .select("type createdBy participants admins")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError(
            "Apenas grupos podem ter administradores.",
        );
    }

    if (!isRoomCreator(room, myId.toString())) {
        throw new ForbiddenError(
            "Only the creator can set admins.",
        );
    }

    if (!room.createdBy || newAdminId === room.createdBy.toString()) {
        throw new BadRequestError("The creator already administers the group.");
    }

    if (!room.participants.some((p) => p.toString() === newAdminId)) {
        throw new BadRequestError("User is not a member of the group.");
    }

    if (room.admins.some((a) => a.toString() === newAdminId)) {
        throw new BadRequestError("User is already an admin of the group.");
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { $addToSet: { admins: newAdminId } },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    const [actor, targetUserDoc] = await Promise.all([
        User.findById(myId).select("name").lean(),
        User.findById(newAdminId).select("name").lean(),
    ]);
    emitSystemMessage(
        roomId,
        `${actor?.name || "Someone"} promoted ${targetUserDoc?.name || "a member"} to an admin of the group.`,
    );

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function removeAdminFromRoom(roomId: string, myId: string, removeAdminId: string) {
    const room = await Room.findById(roomId)
        .select("type createdBy participants admins")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError(
            "Apenas grupos podem ter administradores.",
        );
    }

    if (!isRoomCreator(room, myId.toString())) {
        throw new ForbiddenError(
            "Only the creator can remove admins.",
        );
    }

    if (!room.admins.some((a) => a.toString() === removeAdminId)) {
        throw new BadRequestError("User is not an admin of the group.");
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { $pull: { admins: removeAdminId } },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    const [actor, targetUserDoc] = await Promise.all([
        User.findById(myId).select("name").lean(),
        User.findById(removeAdminId).select("name").lean(),
    ]);
    emitSystemMessage(
        roomId,
        `${actor?.name || "Someone"} demoted ${targetUserDoc?.name || "an admin"} to a member.`,
    );

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function updateGroupAvatar(
    roomId: string,
    myId: string,
    fileBuffer: Buffer,
    mimetype: string,
) {
    const room = await Room.findById(roomId)
        .select("type createdBy admins avatar")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError("Apenas grupos podem ter avatar.");
    }

    if (!isRoomCreatorOrAdmin(room, myId.toString())) {
        throw new ForbiddenError(
            "Only the creator can change the group avatar.",
        );
    }

    const dataUri = `data:${mimetype};base64,${fileBuffer.toString("base64")}`;

    if (room.avatar) {
        const oldPublicId = cloudinaryPublicIdFromUrl(
            room.avatar,
            GROUP_PHOTO_FOLDER,
        );
        if (oldPublicId) {
            try {
                await cloudinary.uploader.destroy(oldPublicId);
            } catch (error) {
                logger.error(
                    { publicId: oldPublicId, error },
                    "failed to remove old group avatar",
                );
            }
        }
    }

    const result = await cloudinary.uploader.upload(dataUri, {
        folder: GROUP_PHOTO_FOLDER,
        transformation: [{ width: 256, height: 256, crop: "fill" }],
    });

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { avatar: result.secure_url },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    const actor = await User.findById(myId).select("name").lean();
    emitSystemMessage(
        roomId,
        `${actor?.name || "Someone"} changed the group photo.`,
    );

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function removeGroupAvatarService(roomId: string, myId: string) {
    const room = await Room.findById(roomId)
        .select("type createdBy admins avatar")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (room.type !== "group") {
        throw new BadRequestError("Apenas grupos podem ter avatar.");
    }

    if (!isRoomCreatorOrAdmin(room, myId.toString())) {
        throw new ForbiddenError(
            "Only the creator can change the group avatar.",
        );
    }

    if (room.avatar) {
        const publicId = cloudinaryPublicIdFromUrl(
            room.avatar,
            GROUP_PHOTO_FOLDER,
        );
        if (publicId) {
            try {
                await cloudinary.uploader.destroy(publicId);
            } catch (error) {
                logger.error(
                    { publicId, error },
                    "failed to remove group avatar",
                );
            }
        }
    }

    const updated = await Room.findByIdAndUpdate(
        roomId,
        { avatar: "" },
        { new: true, runValidators: true },
    )
        .populate("participants", PUBLIC_USER_SELECT)
        .populate("admins", PUBLIC_USER_SELECT)
        .lean();

    broadcastRoomUpdated(roomId, updated);
    return updated;
}

export async function getPinnedMessages(roomId: string, myId: string) {
    const room = await Room.findById(roomId)
        .select("participants pinnedMessages")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (!room.participants.some((p) => p.toString() === myId.toString())) {
        throw new ForbiddenError("Acesso negado.");
    }

    const pinned = (room.pinnedMessages ?? [])
        .slice()
        .sort(
            (a, b) =>
                new Date(b.pinnedAt).getTime() -
                new Date(a.pinnedAt).getTime(),
        );

    const messageIds = pinned.map((p) => p.message);
    const messages = await Message.find({ _id: { $in: messageIds } })
        .populate("sender", SENDER_USER_SELECT)
        .populate({
            path: "parentMessage",
            select: "sender content attachments deleted",
            populate: { path: "sender", select: SENDER_USER_SELECT },
        })
        .lean();

    const messageMap = new Map(messages.map((m) => [m._id.toString(), m]));
    return pinned
        .map((p) => ({
            ...p,
            pinnedAt: p.pinnedAt,
            message: messageMap.get(p.message.toString()) ?? null,
        }))
        .filter((p) => p.message != null);
}
