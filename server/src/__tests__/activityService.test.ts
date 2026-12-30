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
import mongoose from "mongoose";
import type { Server as SocketIOServer } from "socket.io";
import Activity from "../models/Activity";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import Friendship from "../models/Friendship";
import {
    ACTIVITY_RETENTION_MS,
    decodeActivityCursor,
    emitActivityNew,
    encodeActivityCursor,
    getUnreadCount,
    listActivity,
    markActivityReadForUser,
    recordActivity,
    recordAndEmitActivity,
    resolveActivityItems,
} from "../services/activity";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

vi.mock("../config/logger", () => ({
    childLogger: () => ({
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn(),
    }),
    logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn(),
    },
}));

let counter = 0;

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, "-")}-${counter}@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function idOf(doc: { _id: unknown }): string {
    return String(doc._id);
}

function directPair(a: string, b: string) {
    return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a };
}

async function addActivity(
    data: {
        recipient: mongoose.Types.ObjectId;
        actor: mongoose.Types.ObjectId;
        type: "mention" | "reply" | "friend_request" | "group_added" | "missed_call";
        room?: mongoose.Types.ObjectId | null;
        message?: mongoose.Types.ObjectId | null;
        friendship?: mongoose.Types.ObjectId | null;
        callType?: "audio" | "video" | null;
        dedupeKey: string;
        readAt?: Date | null;
    },
) {
    return Activity.create({
        ...data,
        room: data.room ?? null,
        message: data.message ?? null,
        friendship: data.friendship ?? null,
        callType: data.callType ?? null,
        readAt: data.readAt ?? null,
    });
}

async function insertRawActivities(
    docs: Array<{
        _id?: mongoose.Types.ObjectId;
        recipient: mongoose.Types.ObjectId;
        actor: mongoose.Types.ObjectId;
        type: string;
        room?: mongoose.Types.ObjectId | null;
        message?: mongoose.Types.ObjectId | null;
        friendship?: mongoose.Types.ObjectId | null;
        callType?: string | null;
        dedupeKey: string;
        readAt?: Date | null;
        createdAt: Date;
    }>,
) {
    await Activity.collection.insertMany(
        docs.map((doc) => ({
            ...(doc._id ? { _id: doc._id } : {}),
            recipient: doc.recipient,
            actor: doc.actor,
            type: doc.type,
            room: doc.room ?? null,
            message: doc.message ?? null,
            friendship: doc.friendship ?? null,
            callType: doc.callType ?? null,
            dedupeKey: doc.dedupeKey,
            readAt: doc.readAt ?? null,
            createdAt: doc.createdAt,
            updatedAt: doc.createdAt,
        })),
    );
}

interface CapturedMessageQuery {
    ids: string[];
    projection: string;
}

beforeAll(async () => {
    await startTestDb();
});

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
});

afterEach(() => {
    vi.restoreAllMocks();
    removeUserSocket("test-recipient", "socket-1");
});

describe("activity authorization and two-stage hydration", () => {
    it("hydrates all types from current state and never loads content for unauthorized rows", async () => {
        const recipient = await createUser("Recipient");
        const actor = await createUser("Actor");
        const peer = await createUser("Peer");
        const blocked = await createUser("Blocked");
        const deletedActor = await createUser("DeletedActor");
        const recipientId = idOf(recipient);
        const actorId = idOf(actor);
        const recipientObjectId = recipient._id as mongoose.Types.ObjectId;

        await User.updateOne(
            { _id: recipient._id },
            { $set: { blockedUsers: [blocked._id] } },
        );

        const group = await Room.create({
            type: "group",
            name: "Original Group",
            avatar: "group.png",
            participants: [recipient._id, actor._id, peer._id],
        });
        const direct = await Room.create({
            type: "direct",
            participants: [recipient._id, actor._id],
        });
        const blockedDirect = await Room.create({
            type: "direct",
            participants: [recipient._id, blocked._id],
        });

        const mentionMessage = await Message.create({
            sender: actor._id,
            room: group._id,
            content: "m".repeat(150),
        });
        const replyMessage = await Message.create({
            sender: actor._id,
            room: group._id,
            content: "short reply",
        });
        const deletedMessage = await Message.create({
            sender: actor._id,
            room: group._id,
            content: "SECRET_DELETED_CONTENT",
            deleted: true,
        });
        const deletedForMessage = await Message.create({
            sender: actor._id,
            room: group._id,
            content: "SECRET_DELETED_FOR_CONTENT",
            deletedFor: [recipient._id],
        });
        const systemMessage = await Message.create({
            sender: actor._id,
            room: group._id,
            content: "SECRET_SYSTEM_CONTENT",
            type: "system",
        });
        const foreignMessage = await Message.create({
            sender: actor._id,
            room: direct._id,
            content: "SECRET_FOREIGN_CONTENT",
        });
        const blockedDirectMessage = await Message.create({
            sender: blocked._id,
            room: blockedDirect._id,
            content: "SECRET_BLOCKED_CONTENT",
        });

        const pendingFriendship = await Friendship.create({
            ...directPair(actorId, recipientId),
            requester: actor._id,
            recipient: recipient._id,
            status: "pending",
        });
        const acceptedFriendship = await Friendship.create({
            ...directPair(idOf(peer), recipientId),
            requester: peer._id,
            recipient: recipient._id,
            status: "accepted",
        });

        const mentionRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "mention",
            room: group._id,
            message: mentionMessage._id,
            dedupeKey: `mention:${mentionMessage._id}`,
        });
        const replyRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "reply",
            room: group._id,
            message: replyMessage._id,
            dedupeKey: `reply:${replyMessage._id}`,
        });
        const deletedRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "mention",
            room: group._id,
            message: deletedMessage._id,
            dedupeKey: `mention:${deletedMessage._id}`,
        });
        const deletedForRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "reply",
            room: group._id,
            message: deletedForMessage._id,
            dedupeKey: `reply:${deletedForMessage._id}`,
        });
        const systemRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "mention",
            room: group._id,
            message: systemMessage._id,
            dedupeKey: `mention:${systemMessage._id}`,
        });
        const foreignRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "mention",
            room: group._id,
            message: foreignMessage._id,
            dedupeKey: `mention:${foreignMessage._id}`,
        });
        const blockedMentionRow = await addActivity({
            recipient: recipient._id,
            actor: blocked._id,
            type: "mention",
            room: blockedDirect._id,
            message: blockedDirectMessage._id,
            dedupeKey: `mention:${blockedDirectMessage._id}`,
        });
        const groupAddedRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added",
            room: group._id,
            dedupeKey: `group_added:${group._id}:${recipientId}`,
        });
        const pendingFriendRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "friend_request",
            friendship: pendingFriendship._id,
            dedupeKey: `friend_request:${pendingFriendship._id}`,
        });
        const acceptedFriendRow = await addActivity({
            recipient: recipient._id,
            actor: peer._id,
            type: "friend_request",
            friendship: acceptedFriendship._id,
            dedupeKey: `friend_request:${acceptedFriendship._id}`,
        });
        const missedCallRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "missed_call",
            room: direct._id,
            callType: "video",
            dedupeKey: "missed_call:call-1",
        });
        const blockedCallRow = await addActivity({
            recipient: recipient._id,
            actor: blocked._id,
            type: "missed_call",
            room: blockedDirect._id,
            callType: "audio",
            dedupeKey: "missed_call:call-2",
        });
        const missingActorRow = await addActivity({
            recipient: recipient._id,
            actor: deletedActor._id,
            type: "group_added",
            room: group._id,
            dedupeKey: `group_added:${group._id}:${idOf(deletedActor)}`,
        });
        const missingRoomRow = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added",
            room: new mongoose.Types.ObjectId(),
            dedupeKey: "group_added:missing-room",
        });

        await User.findByIdAndDelete(deletedActor._id);
        await User.updateOne(
            { _id: actor._id },
            { $set: { name: "Actor Renamed", avatar: "actor-new.png" } },
        );
        await Room.updateOne(
            { _id: group._id },
            { $set: { name: "Group Renamed", avatar: "group-new.png" } },
        );

        const candidates = await Activity.find({ recipient: recipient._id })
            .select(
                "_id recipient actor type room message friendship callType createdAt readAt",
            )
            .sort({ createdAt: -1, _id: -1 })
            .lean();
        const messageQueries: CapturedMessageQuery[] = [];
        const originalFind = Message.find.bind(Message);
        vi.spyOn(Message, "find").mockImplementation(((
            ...args: Parameters<typeof Message.find>
        ) => {
            const query = originalFind(...args);
            const originalLean = query.lean.bind(query);
            const mutable = query as unknown as {
                lean: (...leanArgs: unknown[]) => unknown;
            };
            mutable.lean = (...leanArgs: unknown[]) => {
                const filter = query.getFilter() as {
                    _id?: { $in?: unknown[] };
                };
                messageQueries.push({
                    ids: (filter._id?.$in ?? []).map(String),
                    projection: JSON.stringify(query.projection()),
                });
                return (originalLean as (...a: unknown[]) => unknown)(
                    ...leanArgs,
                );
            };
            return query;
        }) as typeof Message.find);
        const items = await resolveActivityItems(
            candidates as unknown as Parameters<typeof resolveActivityItems>[0],
            recipientId,
        );

        const ids = new Set(items.map((item) => item.id));
        expect(ids.has(String(mentionRow._id))).toBe(true);
        expect(ids.has(String(replyRow._id))).toBe(true);
        expect(ids.has(String(groupAddedRow._id))).toBe(true);
        expect(ids.has(String(pendingFriendRow._id))).toBe(true);
        expect(ids.has(String(acceptedFriendRow._id))).toBe(true);
        expect(ids.has(String(missedCallRow._id))).toBe(true);
        for (const hidden of [
            deletedRow,
            deletedForRow,
            systemRow,
            foreignRow,
            blockedMentionRow,
            blockedCallRow,
            missingActorRow,
            missingRoomRow,
        ]) {
            expect(ids.has(String(hidden._id))).toBe(false);
        }

        const stageACalls = messageQueries.filter(
            (call) => !call.projection.includes("content"),
        );
        const stageBCalls = messageQueries.filter((call) =>
            call.projection.includes("content"),
        );
        expect(stageACalls).toHaveLength(1);
        expect(stageACalls[0].ids).toContain(String(deletedMessage._id));
        expect(stageACalls[0].ids).toContain(String(deletedForMessage._id));
        expect(stageACalls[0].ids).not.toContain(String(mentionMessage._id) + "x");
        expect(stageBCalls).toHaveLength(1);
        expect(stageBCalls[0].projection).toContain("_id");
        expect(new Set(stageBCalls[0].ids)).toEqual(
            new Set([String(mentionMessage._id), String(replyMessage._id)]),
        );
        expect(stageBCalls[0].ids).not.toContain(String(deletedMessage._id));
        expect(stageBCalls[0].ids).not.toContain(String(deletedForMessage._id));
        expect(stageBCalls[0].ids).not.toContain(String(systemMessage._id));
        expect(stageBCalls[0].ids).not.toContain(String(foreignMessage._id));
        expect(stageBCalls[0].ids).not.toContain(String(blockedDirectMessage._id));

        const mentionItem = items.find((item) => item.id === String(mentionRow._id));
        expect(mentionItem).toMatchObject({
            type: "mention",
            actor: {
                _id: actorId,
                name: "Actor Renamed",
                avatar: "actor-new.png",
            },
            room: {
                id: String(group._id),
                type: "group",
                name: "Group Renamed",
                avatar: "group-new.png",
            },
            preview: `${"m".repeat(137)}...`,
            target: {
                kind: "message",
                roomId: String(group._id),
                messageId: String(mentionMessage._id),
            },
        });
        expect(mentionItem?.preview).toHaveLength(140);
        expect("preview" in (mentionItem ?? {})).toBe(true);

        const replyItem = items.find((item) => item.id === String(replyRow._id));
        expect(replyItem?.preview).toBe("short reply");

        const groupAddedItem = items.find(
            (item) => item.id === String(groupAddedRow._id),
        );
        expect(groupAddedItem).toMatchObject({
            type: "group_added",
            room: { id: String(group._id), type: "group", name: "Group Renamed" },
            target: { kind: "room", roomId: String(group._id) },
        });
        expect(groupAddedItem?.preview).toBeUndefined();

        const pendingItem = items.find(
            (item) => item.id === String(pendingFriendRow._id),
        );
        expect(pendingItem).toMatchObject({
            room: null,
            target: { kind: "friends", tab: "incoming" },
        });
        expect(pendingItem?.preview).toBeUndefined();

        const acceptedItem = items.find(
            (item) => item.id === String(acceptedFriendRow._id),
        );
        expect(acceptedItem).toMatchObject({
            room: null,
            actor: { _id: idOf(peer) },
            target: { kind: "friends", tab: null },
        });

        const missedItem = items.find(
            (item) => item.id === String(missedCallRow._id),
        );
        expect(missedItem).toMatchObject({
            type: "missed_call",
            callType: "video",
            room: {
                id: String(direct._id),
                type: "direct",
                otherUser: { _id: actorId, name: "Actor Renamed" },
            },
            target: { kind: "room", roomId: String(direct._id) },
        });
        expect(missedItem?.preview).toBeUndefined();

        const unread = await getUnreadCount(recipientId);
        expect(unread).toEqual({ unreadCount: 6, unreadCountComplete: true });

        const countQueryCount = messageQueries.length;
        await getUnreadCount(recipientId);
        const countQueries = messageQueries.slice(countQueryCount);
        expect(
            countQueries.some((call) => call.projection.includes("content")),
        ).toBe(false);
        expect(countQueries).toHaveLength(1);
        expect(countQueries[0].projection).not.toContain("content");

        await User.updateOne(
            { _id: recipient._id },
            { $set: { blockedUsers: [] } },
        );
        expect(await getUnreadCount(recipientId)).toEqual({
            unreadCount: 8,
            unreadCountComplete: true,
        });

        await User.updateOne(
            { _id: recipient._id },
            { $set: { blockedUsers: [blocked._id] } },
        );
        expect(await getUnreadCount(recipientId)).toEqual({
            unreadCount: 6,
            unreadCountComplete: true,
        });
    });

    it("emits activity:new only for an authorized newly created row after two-stage hydration", async () => {
        const recipient = await createUser("RecipientEmit");
        const actor = await createUser("ActorEmit");
        const room = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const message = await Message.create({
            sender: actor._id,
            room: room._id,
            content: "hello emit",
        });
        const deletedMessage = await Message.create({
            sender: actor._id,
            room: room._id,
            content: "deleted emit",
            deleted: true,
        });
        const recipientId = idOf(recipient);
        addUserSocket(recipientId, "socket-1");
        const emit = vi.fn();
        const io = {
            to: vi.fn(() => ({ emit })),
        } as unknown as SocketIOServer;

        const valid = await recordActivity({
            recipient: recipientId,
            actor: idOf(actor),
            type: "mention",
            room: idOf(room),
            message: idOf(message),
            dedupeKey: `mention:${message._id}`,
            source: "mention_message",
            sourceId: idOf(message),
        });
        expect(valid.status).toBe("created");
        if (valid.status === "created") {
            await emitActivityNew(io, valid.activity);
        }
        expect(emit).toHaveBeenCalledTimes(1);
        expect(emit).toHaveBeenCalledWith(
            "activity:new",
            expect.objectContaining({
                type: "mention",
                preview: "hello emit",
                target: {
                    kind: "message",
                    roomId: idOf(room),
                    messageId: idOf(message),
                },
            }),
        );

        const hidden = await recordActivity({
            recipient: recipientId,
            actor: idOf(actor),
            type: "mention",
            room: idOf(room),
            message: idOf(deletedMessage),
            dedupeKey: `mention:${deletedMessage._id}`,
            source: "mention_message",
            sourceId: idOf(deletedMessage),
        });
        expect(hidden.status).toBe("created");
        if (hidden.status === "created") {
            await emitActivityNew(io, hidden.activity);
        }
        expect(emit).toHaveBeenCalledTimes(1);

        const deduped = await recordAndEmitActivity(io, {
            recipient: recipientId,
            actor: idOf(actor),
            type: "mention",
            room: idOf(room),
            message: idOf(message),
            dedupeKey: `mention:${message._id}`,
            source: "mention_message",
            sourceId: idOf(message),
        });
        expect(deduped.status).toBe("deduped");
        expect(emit).toHaveBeenCalledTimes(1);
    });
});

describe("activity unread count bounds and retention", () => {
    it("excludes rows older than 90 days even before TTL deletion and uses cutoff per call", async () => {
        const recipient = await createUser("RecipientCutoff");
        const actor = await createUser("ActorCutoff");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const now = new Date();
        const old = new Date(now.getTime() - ACTIVITY_RETENTION_MS - 60_000);
        const fresh = new Date(now.getTime() - 60_000);
        await insertRawActivities([
            {
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "old-1",
                createdAt: old,
            },
            {
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "fresh-1",
                createdAt: fresh,
            },
        ]);
        expect(await Activity.countDocuments()).toBe(2);

        expect(await getUnreadCount(idOf(recipient), now)).toEqual({
            unreadCount: 1,
            unreadCountComplete: true,
        });
        const page = await listActivity(
            idOf(recipient),
            { limit: 20, filter: "all" },
            now,
        );
        expect(page.items).toHaveLength(1);
        expect(page.items[0].createdAt).toBe(fresh.toISOString());
        expect(page.nextCursor).toBeNull();
        expect(await Activity.countDocuments()).toBe(2);
    });

    it("caps authorized candidate processing at 500 with a single key-only lookahead", async () => {
        const recipient = await createUser("RecipientCap");
        const actor = await createUser("ActorCap");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const baseTime = Date.now();
        const docs = Array.from({ length: 500 }, (_, index) => ({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added",
            room: group._id,
            dedupeKey: `cap:${index}`,
            createdAt: new Date(baseTime - index * 1000),
        }));
        await insertRawActivities(docs);
        expect(await getUnreadCount(idOf(recipient))).toEqual({
            unreadCount: 500,
            unreadCountComplete: true,
        });

        await insertRawActivities([
            {
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "cap:500",
                createdAt: new Date(baseTime - 500 * 1000),
            },
        ]);
        const countSpy = vi.spyOn(Activity, "find");
        expect(await getUnreadCount(idOf(recipient))).toEqual({
            unreadCount: 500,
            unreadCountComplete: false,
        });
        const projectionCalls = countSpy.mock.results.map((result) => {
            const query = result.value as unknown as {
                projection: () => unknown;
                getFilter: () => unknown;
            };
            return {
                projection: JSON.stringify(query.projection()),
                filter: JSON.stringify(query.getFilter()),
            };
        });
        countSpy.mockRestore();
        expect(
            projectionCalls.some((call) => call.projection.includes("content")),
        ).toBe(false);
        expect(
            projectionCalls.some(
                (call) =>
                    call.projection === JSON.stringify({ _id: 1 }),
            ),
        ).toBe(true);
    });

    it("reports an incomplete lower-bound zero when 501 unauthorized candidates exist", async () => {
        const recipient = await createUser("RecipientIncompleteZero");
        const actor = await createUser("ActorIncompleteZero");
        const missingRoom = new mongoose.Types.ObjectId();
        const baseTime = Date.now();
        await insertRawActivities(
            Array.from({ length: 501 }, (_, index) => ({
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: missingRoom,
                dedupeKey: `missing:${index}`,
                createdAt: new Date(baseTime - index * 1000),
            })),
        );
        expect(await getUnreadCount(idOf(recipient))).toEqual({
            unreadCount: 0,
            unreadCountComplete: false,
        });
        const page = await listActivity(idOf(recipient), {
            limit: 20,
            filter: "all",
        });
        expect(page.unreadCount).toBe(0);
        expect(page.unreadCountComplete).toBe(false);
    });

    it("counts only authorized candidates within the cap and skips expired rows", async () => {
        const recipient = await createUser("RecipientMixed");
        const actor = await createUser("ActorMixed");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const deletedMessage = await Message.create({
            sender: actor._id,
            room: group._id,
            content: "deleted",
            deleted: true,
        });
        const baseTime = Date.now();
        const docs = Array.from({ length: 6 }, (_, index) => ({
            recipient: recipient._id,
            actor: actor._id,
            type: index < 2 ? "mention" : "group_added",
            room: group._id,
            message: index < 2 ? deletedMessage._id : null,
            dedupeKey: `mixed:${index}`,
            createdAt: new Date(baseTime - index * 1000),
        }));
        await insertRawActivities([
            ...docs,
            {
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "mixed:old",
                createdAt: new Date(baseTime - ACTIVITY_RETENTION_MS - 10_000),
            },
        ]);
        expect(await getUnreadCount(idOf(recipient))).toEqual({
            unreadCount: 4,
            unreadCountComplete: true,
        });
    });
});

describe("activity list pagination", () => {
    it("paginates tied timestamps deterministically, supports filters and can skip unauthorized batches", async () => {
        const recipient = await createUser("RecipientPage");
        const otherUser = await createUser("OtherPage");
        const actor = await createUser("ActorPage");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id, otherUser._id],
        });
        const baseTime = Date.now() - 10_000;
        const ids = Array.from({ length: 5 }, () => new mongoose.Types.ObjectId());
        await insertRawActivities(
            ids.map((id, index) => ({
                _id: id,
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: `page:${index}`,
                createdAt: new Date(baseTime),
                readAt: index === 1 ? new Date() : null,
            })),
        );
        await insertRawActivities([
            {
                recipient: otherUser._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "other-user",
                createdAt: new Date(baseTime + 1000),
            },
        ]);

        const seen: string[] = [];
        let cursor: string | undefined;
        for (let i = 0; i < 10; i++) {
            const page = await listActivity(idOf(recipient), {
                limit: 2,
                filter: "all",
                cursor,
            });
            seen.push(...page.items.map((item) => item.id));
            if (!page.nextCursor) break;
            cursor = page.nextCursor;
        }
        const expected = ids
            .slice()
            .sort((a, b) => String(b).localeCompare(String(a)))
            .map(String);
        expect(seen).toEqual(expected);
        expect(new Set(seen).size).toBe(5);

        const unreadPage = await listActivity(idOf(recipient), {
            limit: 30,
            filter: "unread",
        });
        expect(unreadPage.items).toHaveLength(4);
        expect(unreadPage.items.map((item) => item.id)).not.toContain(
            String(ids[1]),
        );
        expect(unreadPage.unreadCount).toBe(4);
        expect(unreadPage.unreadCountComplete).toBe(true);
        expect(unreadPage.items[0].id).not.toBe(String(ids[0]));

        const malformed = ["not base64!", "", "abc", encodeActivityCursor(new Date(), "bad")];
        for (const bad of malformed) {
            await expect(
                listActivity(idOf(recipient), {
                    limit: 10,
                    filter: "all",
                    cursor: bad,
                }),
            ).rejects.toMatchObject({ statusCode: 400 });
        }

        const expiredCursor = encodeActivityCursor(
            new Date(Date.now() - ACTIVITY_RETENTION_MS - 1000),
            new mongoose.Types.ObjectId(),
        );
        const expiredPage = await listActivity(idOf(recipient), {
            limit: 10,
            filter: "all",
            cursor: expiredCursor,
        });
        expect(expiredPage.items).toEqual([]);
        expect(expiredPage.nextCursor).toBeNull();

        const decoded = decodeActivityCursor(
            encodeActivityCursor(new Date("2026-01-02T03:04:05.678Z"), String(ids[0])),
        );
        expect(decoded.createdAt.toISOString()).toBe("2026-01-02T03:04:05.678Z");
        expect(String(decoded.id)).toBe(String(ids[0]));

        const deletedCursor = encodeActivityCursor(
            new Date(baseTime),
            new mongoose.Types.ObjectId(),
        );
        const cursorPage = await listActivity(idOf(recipient), {
            limit: 30,
            filter: "all",
            cursor: deletedCursor,
        });
        expect(cursorPage.items).toHaveLength(5);
    });

    it("bounds page fill to three raw batches and returns a non-null continuation cursor", async () => {
        const recipient = await createUser("RecipientBatches");
        const actor = await createUser("ActorBatches");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const missingRoom = new mongoose.Types.ObjectId();
        const baseTime = Date.now() - 100_000;
        await insertRawActivities(
            Array.from({ length: 9 }, (_, index) => ({
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: missingRoom,
                dedupeKey: `batch:hidden:${index}`,
                createdAt: new Date(baseTime - index * 1000),
            })),
        );
        await insertRawActivities([
            {
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "batch:visible",
                createdAt: new Date(baseTime - 20_000),
            },
        ]);

        const page = await listActivity(idOf(recipient), {
            limit: 3,
            filter: "all",
        });
        expect(page.items).toEqual([]);
        expect(page.nextCursor).not.toBeNull();
        const nextPage = await listActivity(idOf(recipient), {
            limit: 3,
            filter: "all",
            cursor: page.nextCursor ?? undefined,
        });
        expect(nextPage.items).toHaveLength(1);
        expect(nextPage.nextCursor).toBeNull();
    });
});

describe("activity read mutations", () => {
    it("marks only owned unread ids, returns actually updated ids, and recomputes unread counts", async () => {
        const recipient = await createUser("RecipientRead");
        const other = await createUser("OtherRead");
        const actor = await createUser("ActorRead");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id, other._id],
        });
        const rows = [];
        for (let index = 0; index < 3; index++) {
            rows.push(
                await addActivity({
                    recipient: recipient._id,
                    actor: actor._id,
                    type: "group_added",
                    room: group._id,
                    dedupeKey: `read:${index}`,
                }),
            );
        }
        const otherRow = await addActivity({
            recipient: other._id,
            actor: actor._id,
            type: "group_added",
            room: group._id,
            dedupeKey: "read:other",
        });
        const unknownId = new mongoose.Types.ObjectId().toString();

        const first = await markActivityReadForUser(idOf(recipient), {
            ids: [idOf(rows[0]), idOf(rows[1]), idOf(rows[2]), idOf(otherRow), unknownId],
        });
        expect(new Set(first.ids)).toEqual(
            new Set([idOf(rows[0]), idOf(rows[1]), idOf(rows[2])]),
        );
        expect(first.unreadCount).toBe(0);
        expect(first.unreadCountComplete).toBe(true);

        const second = await markActivityReadForUser(idOf(recipient), {
            ids: [idOf(rows[0]), idOf(otherRow)],
        });
        expect(second.ids).toEqual([]);
        expect(second.unreadCount).toBe(0);
        expect(second.unreadCountComplete).toBe(true);

        const otherUnread = await getUnreadCount(idOf(other));
        expect(otherUnread.unreadCount).toBe(1);
        expect(
            await Activity.findById(otherRow._id).lean(),
        ).toMatchObject({ readAt: null });

        const allResult = await markActivityReadForUser(idOf(recipient), {
            all: true,
        });
        expect(typeof allResult.through).toBe("string");
        expect(allResult.unreadCount).toBe(0);
        expect(allResult.unreadCountComplete).toBe(true);

        const fresh = await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added",
            room: group._id,
            dedupeKey: "read:fresh",
        });
        expect(await getUnreadCount(idOf(recipient))).toEqual({
            unreadCount: 1,
            unreadCountComplete: true,
        });
        const afterAll = await markActivityReadForUser(idOf(recipient), {
            all: true,
        });
        expect(afterAll.unreadCount).toBe(0);
        expect(afterAll.unreadCountComplete).toBe(true);
        expect(
            await Activity.findById(fresh._id).lean(),
        ).toMatchObject({ readAt: expect.any(Date) });
    });

    it("leaves events created after through unread", async () => {
        const recipient = await createUser("RecipientThrough");
        const actor = await createUser("ActorThrough");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        await addActivity({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added",
            room: group._id,
            dedupeKey: "through:old",
        });
        const through = new Date();
        const result = await markActivityReadForUser(
            idOf(recipient),
            { all: true },
            through,
        );
        expect(result.through).toBe(through.toISOString());
        expect(result.unreadCount).toBe(0);
        expect(result.unreadCountComplete).toBe(true);

        const future = new Date(through.getTime() + 5000);
        await insertRawActivities([
            {
                recipient: recipient._id,
                actor: actor._id,
                type: "group_added",
                room: group._id,
                dedupeKey: "through:new",
                createdAt: future,
            },
        ]);
        expect(await getUnreadCount(idOf(recipient))).toEqual({
            unreadCount: 1,
            unreadCountComplete: true,
        });
    });
});

describe("activity write pipeline", () => {
    it("returns created, deduped, concurrent-safe and failed results without throwing", async () => {
        const recipient = await createUser("RecipientWrite");
        const actor = await createUser("ActorWrite");
        const group = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const baseInput = {
            recipient: idOf(recipient),
            actor: idOf(actor),
            type: "group_added" as const,
            room: idOf(group),
            dedupeKey: `group_added:${group._id}:${recipient._id}`,
            source: "group_added" as const,
            sourceId: idOf(group),
        };

        const concurrent = await Promise.all([
            recordActivity(baseInput),
            recordActivity(baseInput),
            recordActivity(baseInput),
        ]);
        expect(concurrent.filter((r) => r.status === "created")).toHaveLength(1);
        expect(concurrent.filter((r) => r.status === "deduped")).toHaveLength(2);
        expect(await Activity.countDocuments()).toBe(1);

        const invalid = await recordActivity({
            ...baseInput,
            dedupeKey: "",
        });
        expect(invalid.status).toBe("failed");

        const createSpy = vi
            .spyOn(Activity, "create")
            .mockRejectedValueOnce(new Error("unexpected boom"));
        const failed = await recordActivity({
            ...baseInput,
            dedupeKey: "group_added:failed",
        });
        expect(failed.status).toBe("failed");
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(await Activity.countDocuments({ dedupeKey: "group_added:failed" })).toBe(0);

        const emitFailed = await recordAndEmitActivity(
            {
                to: () => ({
                    emit: () => {
                        throw new Error("emit boom");
                    },
                }),
            } as unknown as SocketIOServer,
            {
                ...baseInput,
                recipient: idOf(recipient),
                dedupeKey: "group_added:emit-failed",
            },
        );
        expect(emitFailed.status).toBe("created");
        expect(await Activity.countDocuments({ dedupeKey: "group_added:emit-failed" })).toBe(1);
    });
});
