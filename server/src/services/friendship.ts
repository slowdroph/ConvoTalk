import mongoose from "mongoose";
import Friendship from "../models/Friendship";
import User from "../models/User";
import type { IFriendship } from "../types";
import type {
    FriendListPayload,
    FriendPayload,
    FriendRemovalReason,
    FriendRequestListPayload,
    FriendRequestPayload,
    FriendshipState,
    FriendshipStateMap,
    FriendUserPayload,
} from "../../../shared/types";
import { areUsersBlocked, getBlockedUserIds } from "../utils/blocked";
import {
    AppError,
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
} from "../utils/errors";
import { FRIEND_USER_SELECT } from "../constants";
import { getSocketIO } from "../config/io";
import { emitToUser } from "../utils/socket";
import { escapeRegex } from "../utils/regex";
import { logger } from "../config/logger";
import { sendLocalizedPush } from "./pushNotification";
import { getPushCopy } from "../i18n/push";
import {
    cleanupActivitiesForFriendships,
    cleanupActivityForFriendship,
    recordAndEmitActivity,
} from "./activity";

type FriendshipDoc = Pick<
    IFriendship,
    "_id" | "status" | "requester" | "recipient" | "createdAt" | "updatedAt"
>;

function pairOf(a: string, b: string): {
    userLow: string;
    userHigh: string;
} {
    return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a };
}

function isDuplicateKeyError(error: unknown): boolean {
    return (
        !!error &&
        typeof error === "object" &&
        (error as { code?: number }).code === 11000
    );
}

function stateFor(doc: FriendshipDoc, viewerId: string): FriendshipState {
    if (doc.status === "accepted") {
        return {
            status: "accepted",
            friendSince: (doc.updatedAt ?? doc.createdAt).toISOString(),
        };
    }
    const direction: "incoming" | "outgoing" =
        doc.requester.toString() === viewerId ? "outgoing" : "incoming";
    return {
        status: "pending",
        direction,
        requestId: doc._id.toString(),
    };
}

export function toFriendshipState(
    doc: FriendshipDoc,
    viewerId: string,
): FriendshipState {
    return stateFor(doc, viewerId);
}

function otherId(doc: FriendshipDoc, viewerId: string): string {
    return doc.requester.toString() === viewerId
        ? doc.recipient.toString()
        : doc.requester.toString();
}

async function toPublicUser(userId: string): Promise<FriendUserPayload> {
    const user = await User.findById(userId).select(FRIEND_USER_SELECT).lean();
    if (!user) {
        throw new NotFoundError("User not found.");
    }
    return {
        _id: user._id.toString(),
        name: user.name,
        publicId: user.publicId,
        avatar: user.avatar || "",
        status: user.status || "",
        country: user.country || "",
        city: user.city || "",
        lastSeen: user.lastSeen ? user.lastSeen.toISOString() : null,
    };
}

function emitFriendRemoved(
    targetUserId: string,
    friendshipId: string,
    actedUserId: string,
    reason: FriendRemovalReason,
): void {
    const io = getSocketIO();
    if (!io) return;
    void emitToUser(io, targetUserId, "friend:removed", {
        friendshipId,
        userId: actedUserId,
        reason,
    }).catch((error) =>
        logger.error({ error, targetUserId }, "failed to emit friend:removed"),
    );
}

export async function sendFriendRequest(
    myId: string,
    targetId: string,
): Promise<{ friendship: FriendshipState; created: boolean }> {
    if (targetId === myId) {
        throw new BadRequestError(
            "Cannot send a friend request to yourself.",
        );
    }

    const target = await User.findById(targetId).select("_id").lean();
    if (!target) {
        throw new NotFoundError("User not found.");
    }

    if (await areUsersBlocked(myId, targetId)) {
        throw new ForbiddenError(
            "Cannot send a friend request to this user.",
        );
    }

    const pair = pairOf(myId, targetId);
    const filter = { userLow: pair.userLow, userHigh: pair.userHigh };

    let existing: IFriendship | null = null;
    let created: IFriendship | null = null;

    try {
        const before = await Friendship.findOneAndUpdate(
            filter,
            {
                $setOnInsert: {
                    userLow: pair.userLow,
                    userHigh: pair.userHigh,
                    requester: myId,
                    recipient: targetId,
                    status: "pending" as const,
                },
            },
            { upsert: true, new: false, runValidators: true },
        );
        if (before === null) {
            created = await Friendship.findOne(filter);
        } else {
            existing = before;
        }
    } catch (error) {
        if (isDuplicateKeyError(error)) {
            existing = await Friendship.findOne(filter);
        } else {
            throw error;
        }
    }

    if (created) {
        const sender = await toPublicUser(myId);
        const io = getSocketIO();
        if (io) {
            void emitToUser(io, targetId, "friend:request", {
                requestId: created._id.toString(),
                sender,
                createdAt: created.createdAt.toISOString(),
            }).catch((error) =>
                logger.error(
                    { error, targetId },
                    "failed to emit friend:request",
                ),
            );
        }
        try {
            await sendLocalizedPush([targetId], (language) => ({
                title: getPushCopy(language).friendRequest(sender.name),
                body: sender.name,
                icon: "/icon-192.png",
                badge: "/icon-192.png",
                tag: `friend-request-${created!._id.toString()}`,
                data: { senderId: myId, url: "/friends" },
            }));
        } catch (error) {
            logger.error(
                { error, targetId },
                "failed to send friend request push",
            );
        }
        try {
            await recordAndEmitActivity(getSocketIO(), {
                recipient: targetId,
                actor: myId,
                type: "friend_request",
                friendship: created._id.toString(),
                dedupeKey: `friend_request:${created._id.toString()}`,
                source: "friend_request",
                sourceId: created._id.toString(),
            });
        } catch {
            // Activity failures must not block friend requests.
        }
        return { friendship: stateFor(created, myId), created: true };
    }

    if (!existing) {
        throw new ConflictError("Could not create the request.");
    }

    if (existing.status === "accepted") {
        throw new ConflictError("You are already friends.");
    }

    const reciprocal = existing.recipient.toString() === myId;
    throw new AppError(409, "CONFLICT", "A friend request is already pending.", {
        code: "FRIEND_REQUEST_EXISTS",
        friendship: stateFor(existing, myId),
        reciprocal,
    });
}

export async function acceptFriendRequest(
    myId: string,
    requestId: string,
): Promise<{ friendship: FriendshipState }> {
    const doc = await Friendship.findById(requestId).lean();
    if (!doc) {
        throw new NotFoundError("Friend request not found.");
    }
    if (doc.status !== "pending" || doc.recipient.toString() !== myId) {
        throw new ConflictError("The friend request is no longer pending.");
    }
    if (await areUsersBlocked(myId, doc.requester.toString())) {
        throw new ForbiddenError(
            "Cannot accept this user's friend request.",
        );
    }

    const updated = await Friendship.findOneAndUpdate(
        { _id: requestId, status: "pending", recipient: myId },
        { $set: { status: "accepted" } },
        { new: true, runValidators: true },
    );
    if (!updated) {
        throw new ConflictError("The friend request is no longer pending.");
    }

    const io = getSocketIO();
    const requesterId = updated.requester.toString();
    const friend = await toPublicUser(myId);
    if (io) {
        void emitToUser(io, requesterId, "friend:accepted", {
            requestId: updated._id.toString(),
            friend,
            acceptedAt: updated.updatedAt.toISOString(),
        }).catch((error) =>
            logger.error(
                { error, requesterId },
                "failed to emit friend:accepted",
            ),
        );
    }
    try {
        await sendLocalizedPush([requesterId], (language) => ({
            title: getPushCopy(language).friendAccepted(friend.name),
            body: friend.name,
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            tag: `friend-accepted-${updated._id.toString()}`,
            data: { senderId: myId, url: "/friends" },
        }));
    } catch (error) {
        logger.error(
            { error, requesterId },
            "failed to send friend accepted push",
        );
    }

    return { friendship: stateFor(updated, myId) };
}

export async function rejectFriendRequest(
    myId: string,
    requestId: string,
): Promise<{ removed: true }> {
    const removed = await Friendship.findOneAndDelete({
        _id: requestId,
        status: "pending",
        recipient: myId,
    });
    if (!removed) {
        const doc = await Friendship.findById(requestId).lean();
        if (!doc) {
            throw new NotFoundError("Friend request not found.");
        }
        throw new ConflictError("The friend request is no longer pending.");
    }
    await cleanupActivityForFriendship(removed._id.toString());
    emitFriendRemoved(
        removed.requester.toString(),
        removed._id.toString(),
        myId,
        "rejected",
    );
    return { removed: true };
}

export async function cancelFriendRequest(
    myId: string,
    requestId: string,
): Promise<{ removed: true }> {
    const removed = await Friendship.findOneAndDelete({
        _id: requestId,
        status: "pending",
        requester: myId,
    });
    if (!removed) {
        const doc = await Friendship.findById(requestId).lean();
        if (!doc) {
            throw new NotFoundError("Friend request not found.");
        }
        throw new ConflictError("The friend request is no longer pending.");
    }
    await cleanupActivityForFriendship(removed._id.toString());
    emitFriendRemoved(
        removed.recipient.toString(),
        removed._id.toString(),
        myId,
        "cancelled",
    );
    return { removed: true };
}

export async function removeFriend(
    myId: string,
    targetId: string,
): Promise<{ removed: true }> {
    const pair = pairOf(myId, targetId);
    const removed = await Friendship.findOneAndDelete({
        userLow: pair.userLow,
        userHigh: pair.userHigh,
        status: "accepted",
    });
    if (!removed) {
        const doc = await Friendship.findOne({
            userLow: pair.userLow,
            userHigh: pair.userHigh,
        }).lean();
        if (!doc) {
            throw new NotFoundError("Friendship not found.");
        }
        throw new ConflictError("You are not friends yet.");
    }
    await cleanupActivityForFriendship(removed._id.toString());
    emitFriendRemoved(
        targetId,
        removed._id.toString(),
        myId,
        "removed",
    );
    return { removed: true };
}

export async function removeFriendshipForBlock(
    blockerId: string,
    targetId: string,
): Promise<void> {
    const pair = pairOf(blockerId, targetId);
    const removed = await Friendship.findOneAndDelete({
        userLow: pair.userLow,
        userHigh: pair.userHigh,
    });
    if (removed) {
        await cleanupActivityForFriendship(removed._id.toString());
        emitFriendRemoved(
            targetId,
            removed._id.toString(),
            blockerId,
            "blocked",
        );
    }
}

export async function deleteFriendshipsForUser(userId: string): Promise<void> {
    const filter = { $or: [{ userLow: userId }, { userHigh: userId }] };
    const friendships = await Friendship.find(filter)
        .select("_id")
        .lean<{ _id: unknown }[]>();
    await Friendship.deleteMany(filter);
    await cleanupActivitiesForFriendships(
        friendships.map((friendship) => String(friendship._id)),
    );
}

export interface FriendListQuery {
    q?: string;
    limit: number;
    before?: string;
    beforeId?: string;
}

export async function listFriends(
    myId: string,
    query: FriendListQuery,
): Promise<FriendListPayload> {
    const filter: Record<string, unknown> = {
        status: "accepted",
        $or: [{ userLow: myId }, { userHigh: myId }],
    };

    if (query.before && query.beforeId) {
        filter.$and = [
            {
                $or: [
                    { createdAt: { $lt: new Date(query.before) } },
                    {
                        createdAt: new Date(query.before),
                        _id: { $lt: query.beforeId },
                    },
                ],
            },
        ];
    }

    const docs = await Friendship.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(query.limit + 1)
        .lean();

    const hasMore = docs.length > query.limit;
    const page = hasMore ? docs.slice(0, query.limit) : docs;

    const blocked = new Set(await getBlockedUserIds(myId));
    const term = query.q?.trim();

    const friends: FriendPayload[] = [];
    for (const doc of page) {
        const friendId = otherId(doc as FriendshipDoc, myId);
        if (blocked.has(friendId)) continue;
        const user = await toPublicUser(friendId);
        if (term) {
            const matches =
                user.name.toLowerCase().includes(term.toLowerCase()) ||
                user.publicId.toLowerCase().includes(term.toLowerCase());
            if (!matches) continue;
        }
        friends.push({
            user,
            friendship: stateFor(doc as FriendshipDoc, myId),
        });
    }

    const last = page[page.length - 1];
    const nextCursor =
        hasMore && last
            ? `${(last.createdAt as Date).toISOString()}|${last._id.toString()}`
            : null;

    return { friends, nextCursor };
}

export async function listFriendRequests(
    myId: string,
    direction: "incoming" | "outgoing",
): Promise<FriendRequestListPayload> {
    const filter =
        direction === "incoming"
            ? { recipient: myId, status: "pending" as const }
            : { requester: myId, status: "pending" as const };

    const docs = await Friendship.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .lean();

    const requests: FriendRequestPayload[] = [];
    for (const doc of docs) {
        const cast = doc as unknown as FriendshipDoc;
        const other = otherId(cast, myId);
        requests.push({
            requestId: cast._id.toString(),
            user: await toPublicUser(other),
            direction,
            createdAt: cast.createdAt.toISOString(),
        });
    }

    return { requests };
}

export async function getFriendshipState(
    myId: string,
    targetId: string,
): Promise<FriendshipState> {
    if (myId === targetId) {
        return { status: "none" };
    }
    const pair = pairOf(myId, targetId);
    const doc = await Friendship.findOne({
        userLow: pair.userLow,
        userHigh: pair.userHigh,
    }).lean();
    if (!doc) {
        return { status: "none" };
    }
    return stateFor(doc as unknown as FriendshipDoc, myId);
}

export async function getFriendshipStates(
    myId: string,
    targetIds: string[],
): Promise<FriendshipStateMap> {
    const unique = Array.from(new Set(targetIds)).filter((id) => id !== myId);
    const states: FriendshipStateMap = {};
    for (const id of targetIds) {
        states[id] = { status: "none" };
    }
    if (unique.length === 0) {
        return states;
    }

    const pairs = unique.map((id) => pairOf(myId, id));
    const docs = await Friendship.find({
        $or: pairs.map((p) => ({
            userLow: p.userLow,
            userHigh: p.userHigh,
        })),
    }).lean();

    for (const doc of docs) {
        const cast = doc as unknown as FriendshipDoc;
        const other = otherId(cast, myId);
        states[other] = stateFor(cast, myId);
    }

    return states;
}

export async function friendshipExistsForIds(
    myId: string,
    targetIds: string[],
): Promise<Set<string>> {
    const states = await getFriendshipStates(myId, targetIds);
    const result = new Set<string>();
    for (const [id, state] of Object.entries(states)) {
        if (state.status !== "none") result.add(id);
    }
    return result;
}