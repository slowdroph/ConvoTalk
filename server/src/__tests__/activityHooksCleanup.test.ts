import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import Activity from "../models/Activity";
import Friendship from "../models/Friendship";
import { generatePublicId } from "../utils/publicId";
import {
    acceptFriendRequest,
    cancelFriendRequest,
    rejectFriendRequest,
    removeFriend,
    sendFriendRequest,
} from "../services/friendship";
import {
    addMemberToRoom,
    createGroupRoom,
    deleteRoomService,
    joinPublicRoom,
    leaveGroupRoom,
    removeMemberFromRoom,
} from "../services/room";
import { blockUserService, deleteAccount } from "../services/user";
import { getUnreadCount, listActivity } from "../services/activity";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";
import { setSocketIO } from "../config/io";
import type { Server as SocketIOServer } from "socket.io";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

vi.mock("../services/pushNotification", () => ({
    sendLocalizedPush: vi.fn().mockResolvedValue(undefined),
}));

let counter = 0;

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase()}-${counter}-hc@test.com`,
        publicId: generatePublicId(),
        password: await bcrypt.hash("password123", 4),
        verified: true,
    });
}

function idOf(doc: { _id: unknown }): string {
    return String(doc._id);
}

async function makeGroupWithActivity(
    creator: { _id: mongoose.Types.ObjectId },
    member: { _id: mongoose.Types.ObjectId },
    other: { _id: mongoose.Types.ObjectId },
) {
    const room = await Room.create({
        type: "group",
        name: "Cleanup Group",
        visibility: "private",
        createdBy: creator._id,
        participants: [creator._id, other._id],
        admins: [creator._id],
    });
    const roomId = idOf(room);
    await addMemberToRoom(roomId, idOf(creator), idOf(member));
    const message = await Message.create({
        sender: creator._id,
        room: room._id,
        content: "member mention",
    });
    const mention = await Activity.create({
        recipient: member._id,
        actor: creator._id,
        type: "mention",
        room: room._id,
        message: message._id,
        dedupeKey: `mention:${message._id}`,
    });
    const otherMessage = await Message.create({
        sender: member._id,
        room: room._id,
        content: "other mention",
    });
    const otherMention = await Activity.create({
        recipient: other._id,
        actor: member._id,
        type: "mention",
        room: room._id,
        message: otherMessage._id,
        dedupeKey: `mention:${otherMessage._id}`,
    });
    return { room, roomId, mention, otherMention, message, otherMessage };
}

beforeAll(async () => {
    await startTestDb();
});

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
    setSocketIO(null as unknown as SocketIOServer);
    counter = 0;
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("friend_request hook and friendship cleanup", () => {
    it("creates one friend_request Activity only on created request and keeps it on accept", async () => {
        const alice = await createUser("FriendA");
        const bob = await createUser("FriendB");
        const first = await sendFriendRequest(idOf(alice), idOf(bob));
        expect(first.created).toBe(true);
        const requestId = (first.friendship as { requestId: string })
            .requestId;

        const rows = await Activity.find({ type: "friend_request" }).lean();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            recipient: bob._id,
            actor: alice._id,
            friendship: new mongoose.Types.ObjectId(requestId),
            dedupeKey: `friend_request:${requestId}`,
            room: null,
            message: null,
            readAt: null,
        });

        await expect(
            sendFriendRequest(idOf(alice), idOf(bob)),
        ).rejects.toMatchObject({ statusCode: 409 });
        await expect(
            sendFriendRequest(idOf(bob), idOf(alice)),
        ).rejects.toMatchObject({
            statusCode: 409,
            details: { reciprocal: true },
        });
        expect(await Activity.countDocuments()).toBe(1);

        await acceptFriendRequest(idOf(bob), requestId);
        expect(await Activity.countDocuments()).toBe(1);
        await expect(
            sendFriendRequest(idOf(alice), idOf(bob)),
        ).rejects.toMatchObject({ statusCode: 409 });
        expect(await Activity.countDocuments()).toBe(1);
        const list = await listActivity(idOf(bob), {
            limit: 20,
            filter: "all",
        });
        expect(list.items).toHaveLength(1);
        expect(list.items[0]).toMatchObject({
            type: "friend_request",
            target: { kind: "friends", tab: null },
        });
    });

    it("cleans friend_request Activity on reject, cancel, remove and block", async () => {
        const rejectPair = [await createUser("RejectA"), await createUser("RejectB")] as const;
        const rejected = await sendFriendRequest(
            idOf(rejectPair[0]),
            idOf(rejectPair[1]),
        );
        await rejectFriendRequest(
            idOf(rejectPair[1]),
            (rejected.friendship as { requestId: string }).requestId,
        );
        expect(await Activity.countDocuments()).toBe(0);

        const cancelPair = [await createUser("CancelA"), await createUser("CancelB")] as const;
        const cancelled = await sendFriendRequest(
            idOf(cancelPair[0]),
            idOf(cancelPair[1]),
        );
        await cancelFriendRequest(
            idOf(cancelPair[0]),
            (cancelled.friendship as { requestId: string }).requestId,
        );
        expect(await Activity.countDocuments()).toBe(0);

        const removePair = [await createUser("RemoveA"), await createUser("RemoveB")] as const;
        const toAccept = await sendFriendRequest(
            idOf(removePair[0]),
            idOf(removePair[1]),
        );
        await acceptFriendRequest(
            idOf(removePair[1]),
            (toAccept.friendship as { requestId: string }).requestId,
        );
        expect(await Activity.countDocuments()).toBe(1);
        await removeFriend(idOf(removePair[0]), idOf(removePair[1]));
        expect(await Activity.countDocuments()).toBe(0);

        const blockPair = [await createUser("BlockA"), await createUser("BlockB")] as const;
        const blocked = await sendFriendRequest(
            idOf(blockPair[0]),
            idOf(blockPair[1]),
        );
        expect(blocked.created).toBe(true);
        expect(await Activity.countDocuments()).toBe(1);
        await blockUserService(idOf(blockPair[1]), idOf(blockPair[0]));
        expect(await Activity.countDocuments()).toBe(0);
    });

    it("isolates Activity write and cleanup failures from friendship operations", async () => {
        const alice = await createUser("FriendFailA");
        const bob = await createUser("FriendFailB");
        vi.spyOn(Activity, "create").mockRejectedValueOnce(
            Object.assign(new Error("SECRET_WRITE"), {
                name: "MongoServerError",
                code: 121,
            }),
        );
        const created = await sendFriendRequest(idOf(alice), idOf(bob));
        expect(created.created).toBe(true);
        expect(await Activity.countDocuments()).toBe(0);

        const second = [await createUser("FriendFailC"), await createUser("FriendFailD")] as const;
        const request = await sendFriendRequest(idOf(second[0]), idOf(second[1]));
        const deleteSpy = vi
            .spyOn(Activity, "deleteMany")
            .mockRejectedValueOnce(new Error("SECRET_CLEANUP"));
        const result = await rejectFriendRequest(
            idOf(second[1]),
            (request.friendship as { requestId: string }).requestId,
        );
        deleteSpy.mockRestore();
        expect(result.removed).toBe(true);
        expect(await Friendship.countDocuments()).toBe(1);
    });

    it("removes recipient and actor Activity on account deletion", async () => {
        const target = await createUser("AccountTarget");
        const actor = await createUser("AccountActor");
        const unrelated = await createUser("AccountUnrelated");
        const room = await Room.create({
            type: "group",
            name: "Account",
            participants: [target._id, actor._id, unrelated._id],
        });

        const targetMessage = await Message.create({
            sender: actor._id,
            room: room._id,
            content: "for target",
        });
        await Activity.create({
            recipient: target._id,
            actor: actor._id,
            type: "mention",
            room: room._id,
            message: targetMessage._id,
            dedupeKey: `mention:${targetMessage._id}`,
        });
        const actorMessage = await Message.create({
            sender: target._id,
            room: room._id,
            content: "from target",
        });
        await Activity.create({
            recipient: actor._id,
            actor: target._id,
            type: "mention",
            room: room._id,
            message: actorMessage._id,
            dedupeKey: `mention:${actorMessage._id}`,
        });
        await Activity.create({
            recipient: unrelated._id,
            actor: actor._id,
            type: "group_added",
            room: room._id,
            dedupeKey: `group_added:${room._id}:${unrelated._id}`,
        });

        await deleteAccount(idOf(target), "password123");
        const remaining = await Activity.find().lean();
        expect(remaining).toHaveLength(1);
        expect(String(remaining[0].recipient)).toBe(idOf(unrelated));
    });
});

describe("group_added hook and Option A lifecycle", () => {
    it("creates group_added only on direct add, not public join/create/already member", async () => {
        const creator = await createUser("GroupCreator");
        const added = await createUser("GroupAdded");
        const joiner = await createUser("GroupJoiner");

        const created = await createGroupRoom(
            idOf(creator),
            "Public Group",
            "",
            [],
            "public",
        );
        expect(created).not.toBeNull();
        expect(await Activity.countDocuments()).toBe(0);

        const roomId = String((created as { _id: unknown })._id);
        await joinPublicRoom(roomId, idOf(joiner));
        expect(await Activity.countDocuments()).toBe(0);

        await addMemberToRoom(roomId, idOf(creator), idOf(added));
        const rows = await Activity.find().lean();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            recipient: added._id,
            actor: creator._id,
            type: "group_added",
            room: new mongoose.Types.ObjectId(roomId),
            dedupeKey: `group_added:${roomId}:${idOf(added)}`,
        });

        await expect(
            addMemberToRoom(roomId, idOf(creator), idOf(added)),
        ).rejects.toMatchObject({ statusCode: 400 });
        expect(await Activity.countDocuments()).toBe(1);
    });

    it("preserves group_added across leave/removal, removes other room Activity, hides while absent, and reuses row on re-add", async () => {
        const creator = await createUser("OaCreator");
        const member = await createUser("OaMember");
        const other = await createUser("OaOther");
        const { room, roomId, mention, otherMention } =
            await makeGroupWithActivity(creator, member, other);

        const groupAdded = await Activity.findOne({
            recipient: member._id,
            room: room._id,
            type: "group_added",
        }).lean();
        expect(groupAdded).not.toBeNull();
        const originalCreatedAt = new Date(Date.now() - 60_000);
        const originalReadAt = new Date(Date.now() - 30_000);
        await Activity.collection.updateOne(
            { _id: groupAdded!._id },
            { $set: { createdAt: originalCreatedAt, readAt: originalReadAt } },
        );

        await removeMemberFromRoom(roomId, idOf(creator), idOf(member));

        expect(await Activity.findById(mention._id).lean()).toBeNull();
        const survivor = await Activity.findById(groupAdded!._id).lean();
        expect(survivor).not.toBeNull();
        expect(survivor!.readAt).toEqual(originalReadAt);
        expect(survivor!.createdAt).toEqual(originalCreatedAt);
        expect(await Activity.findById(otherMention._id).lean()).not.toBeNull();

        const hiddenList = await listActivity(idOf(member), {
            limit: 20,
            filter: "all",
        });
        expect(hiddenList.items).toHaveLength(0);
        expect(hiddenList.unreadCount).toBe(0);
        expect(hiddenList.unreadCountComplete).toBe(true);
        expect(await getUnreadCount(idOf(member))).toEqual({
            unreadCount: 0,
            unreadCountComplete: true,
        });

        const emit = vi.fn();
        const fakeIo = {
            to: vi.fn(() => ({ emit })),
        } as unknown as SocketIOServer;
        setSocketIO(fakeIo);
        const memberId = idOf(member);
        addUserSocket(memberId, "socket-option-a");
        try {
            await addMemberToRoom(roomId, idOf(creator), memberId);
        } finally {
            removeUserSocket(memberId, "socket-option-a");
            setSocketIO(null as unknown as SocketIOServer);
        }
        const rowsAfterReadd = await Activity.find({
            recipient: member._id,
            room: room._id,
        }).lean();
        expect(rowsAfterReadd).toHaveLength(1);
        expect(rowsAfterReadd[0]._id).toEqual(groupAdded!._id);
        expect(rowsAfterReadd[0].createdAt).toEqual(originalCreatedAt);
        expect(rowsAfterReadd[0].readAt).toEqual(originalReadAt);
        expect(
            emit.mock.calls.some((call) => call[0] === "activity:new"),
        ).toBe(false);

        const visibleList = await listActivity(memberId, {
            limit: 20,
            filter: "all",
        });
        expect(visibleList.items).toHaveLength(1);
        expect(visibleList.items[0].type).toBe("group_added");
        const unread = await getUnreadCount(memberId);
        expect(unread).toEqual({
            unreadCount: 0,
            unreadCountComplete: true,
        });
        const readList = await listActivity(memberId, {
            limit: 20,
            filter: "all",
        });
        expect(readList.items[0].readAt).toBe(originalReadAt.toISOString());

        // Leave path also preserves group_added.
        await leaveGroupRoom(roomId, memberId);
        expect(await Activity.findById(groupAdded!._id).lean()).not.toBeNull();
    });

    it("removes all room Activity on permanent group deletion", async () => {
        const creator = await createUser("DelCreator");
        const member = await createUser("DelMember");
        const other = await createUser("DelOther");
        const { roomId } = await makeGroupWithActivity(creator, member, other);
        expect(await Activity.countDocuments({ room: roomId })).toBeGreaterThan(0);

        await deleteRoomService(roomId, idOf(creator));
        expect(await Activity.countDocuments({ room: roomId })).toBe(0);
        expect(await Room.findById(roomId).lean()).toBeNull();
    });

    it("removes caller DM Activity while keeping the other user's copy, then removes all on final delete", async () => {
        const alice = await createUser("DmAlice");
        const bob = await createUser("DmBob");
        const room = await Room.create({
            type: "direct",
            participants: [alice._id, bob._id],
        });
        const roomId = idOf(room);
        const message = await Message.create({
            sender: bob._id,
            room: room._id,
            content: "dm",
        });
        await Activity.create([
            {
                recipient: alice._id,
                actor: bob._id,
                type: "reply",
                room: room._id,
                message: message._id,
                dedupeKey: `reply:${message._id}:alice`,
            },
            {
                recipient: bob._id,
                actor: alice._id,
                type: "reply",
                room: room._id,
                message: message._id,
                dedupeKey: `reply:${message._id}:bob`,
            },
        ]);

        const first = await deleteRoomService(roomId, idOf(alice));
        expect(first).toMatchObject({ type: "direct", remainingParticipants: 1 });
        expect(
            await Activity.countDocuments({ room: roomId, recipient: alice._id }),
        ).toBe(0);
        expect(
            await Activity.countDocuments({ room: roomId, recipient: bob._id }),
        ).toBe(1);
        expect(await Room.findById(roomId).lean()).not.toBeNull();

        const final = await deleteRoomService(roomId, idOf(bob));
        expect(final).toMatchObject({ type: "direct", remainingParticipants: 0 });
        expect(await Activity.countDocuments({ room: roomId })).toBe(0);
        expect(await Room.findById(roomId).lean()).toBeNull();
    });

    it("isolates Activity failures from add/remove/delete room operations", async () => {
        const creator = await createUser("RoomFailCreator");
        const member = await createUser("RoomFailMember");
        const other = await createUser("RoomFailOther");
        const { room, roomId, mention } =
            await makeGroupWithActivity(creator, member, other);

        const createSpy = vi
            .spyOn(Activity, "create")
            .mockRejectedValueOnce(
                Object.assign(new Error("SECRET_ADD_FAIL"), {
                    name: "MongoServerError",
                    code: 121,
                }),
            );
        const toAdd = await createUser("RoomFailAdded");
        const updated = await addMemberToRoom(roomId, idOf(creator), idOf(toAdd));
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(
            (updated as { participants: unknown[] }).participants.length,
        ).toBeGreaterThanOrEqual(3);
        expect(
            await Activity.countDocuments({
                recipient: toAdd._id,
                type: "group_added",
            }),
        ).toBe(0);

        const deleteSpy = vi
            .spyOn(Activity, "deleteMany")
            .mockRejectedValueOnce(new Error("SECRET_CLEANUP_FAIL"));
        const afterRemove = await removeMemberFromRoom(
            roomId,
            idOf(creator),
            idOf(member),
        );
        deleteSpy.mockRestore();
        expect(afterRemove).not.toBeNull();
        expect(
            (afterRemove as { participants: unknown[] }).participants.some(
                (p) => String(p) === idOf(member),
            ),
        ).toBe(false);
        // Cleanup failed best-effort, but read-time auth already hides it.
        const hidden = await listActivity(idOf(member), {
            limit: 20,
            filter: "all",
        });
        expect(hidden.items).toHaveLength(0);

        // Account deletion cleanup failure also does not fail deletion.
        const user = await createUser("RoomFailAccount");
        const cleanupSpy = vi
            .spyOn(Activity, "deleteMany")
            .mockRejectedValueOnce(new Error("SECRET_ACCOUNT_CLEANUP"));
        await expect(
            deleteAccount(idOf(user), "password123"),
        ).resolves.toBeDefined();
        cleanupSpy.mockRestore();
        expect(await User.findById(user._id).lean()).toBeNull();
        expect(mention._id).toBeDefined();
        expect(room._id).toBeDefined();
    });
});
