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
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import ReadLog from "../models/ReadLog";
import ConversationPreference from "../models/ConversationPreference";
import roomRoutes from "../routes/rooms";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { generatePublicId } from "../utils/publicId";
import {
    markConversationRead,
    markConversationUnread,
} from "../services/conversationPreference";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

let app: express.Express;

function createApp(): express.Express {
    const instance = express();
    instance.use(express.json());
    instance.use("/api/rooms", roomRoutes);
    instance.use(errorHandler);
    return instance;
}

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function tokenFor(user: { _id: unknown }): string {
    return signAccessToken(
        String(user._id),
        String(new mongoose.Types.ObjectId()),
    );
}

function auth(req: request.Test, user: { _id: unknown }): request.Test {
    return req.set("Authorization", `Bearer ${tokenFor(user)}`);
}

function roomIdOf(room: { _id: unknown }): string {
    return String(room._id);
}

function userIdOf(user: { _id: unknown }): string {
    return String(user._id);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function findRoomDoc(roomId: string) {
    return Room.findById(roomId).lean<{
        lastReadAt?: Map<string, Date> | Record<string, Date>;
        participants?: unknown[];
    }>();
}

function lastReadAtFor(
    room: Awaited<ReturnType<typeof findRoomDoc>>,
    userId: string,
): Date | undefined {
    const value = room?.lastReadAt;
    if (!value) return undefined;
    if (value instanceof Map) return value.get(userId);
    return (value as Record<string, Date>)[userId];
}

beforeAll(async () => {
    await startTestDb();
    app = createApp();
}, 180_000);

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("conversation preferences REST", () => {
    it("isola preferências por usuário e retorna apenas as preferências do solicitante no GET", async () => {
        const alice = await createUser("Alice", "alice@test.com");
        const bob = await createUser("Bob", "bob@test.com");
        const carol = await createUser("Carol", "carol@test.com");
        const outsider = await createUser("Outsider", "outsider@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id, carol._id],
        });
        const roomId = roomIdOf(room);

        const alicePatch = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            alice,
        ).send({ pinned: true });
        expect(alicePatch.status).toBe(200);
        expect(alicePatch.body).toEqual({
            roomId,
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 1,
        });

        const bobPatch = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            bob,
        ).send({ muted: true });
        expect(bobPatch.status).toBe(200);
        expect(bobPatch.body.preferences).toEqual({
            pinned: false,
            muted: true,
            archived: false,
            markedUnread: false,
        });
        expect(bobPatch.body.revision).toBe(1);

        const aliceList = await auth(
            request(app).get("/api/rooms"),
            alice,
        );
        expect(aliceList.status).toBe(200);
        const aliceRoom = aliceList.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(aliceRoom.preferences).toEqual({
            pinned: true,
            muted: false,
            archived: false,
            markedUnread: false,
        });
        expect(aliceRoom.revision).toBe(1);

        const bobList = await auth(request(app).get("/api/rooms"), bob);
        const bobRoom = bobList.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(bobRoom.preferences).toEqual({
            pinned: false,
            muted: true,
            archived: false,
            markedUnread: false,
        });
        expect(bobRoom.revision).toBe(1);

        const carolList = await auth(request(app).get("/api/rooms"), carol);
        const carolRoom = carolList.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(carolRoom.preferences).toEqual({
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
        });
        expect(carolRoom.revision).toBe(0);

        const outsiderList = await auth(
            request(app).get("/api/rooms"),
            outsider,
        );
        expect(outsiderList.body).toEqual([]);

        expect(
            (
                await auth(
                    request(app).patch(
                        `/api/rooms/${roomId}/preferences`,
                    ),
                    outsider,
                ).send({ pinned: true })
            ).status,
        ).toBe(403);
        expect(
            (
                await auth(
                    request(app).post(`/api/rooms/${roomId}/read`),
                    outsider,
                )
            ).status,
        ).toBe(403);
        expect(
            (
                await auth(
                    request(app).post(`/api/rooms/${roomId}/unread`),
                    outsider,
                )
            ).status,
        ).toBe(403);

        const missingRoomId = String(new mongoose.Types.ObjectId());
        expect(
            (
                await auth(
                    request(app).patch(
                        `/api/rooms/${missingRoomId}/preferences`,
                    ),
                    alice,
                ).send({ pinned: true })
            ).status,
        ).toBe(404);
    });

    it("valida id, corpo, chaves desconhecidas, PATCH vazio e autenticação", async () => {
        const alice = await createUser("Alice", "alice-val@test.com");
        const bob = await createUser("Bob", "bob-val@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);

        const invalidBodies: unknown[] = [
            {},
            { pinned: "true" },
            { muted: 1 },
            { archived: null },
            { markedUnread: true },
            { pinned: true, unknownKey: true },
            { pinned: true, userId: userIdOf(bob) },
            { pinned: true, expectedRevision: 1 },
        ];

        for (const body of invalidBodies) {
            const res = await auth(
                request(app).patch(`/api/rooms/${roomId}/preferences`),
                alice,
            ).send(body as Record<string, unknown>);
            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
            expect(res.body.error.code).toBe("VALIDATION_ERROR");
        }

        for (const path of [
            `/api/rooms/not-an-id/preferences`,
            `/api/rooms/not-an-id/read`,
            `/api/rooms/not-an-id/unread`,
        ]) {
            const req =
                path.endsWith("preferences")
                    ? request(app).patch(path).send({ pinned: true })
                    : request(app).post(path);
            const res = await auth(req, alice);
            expect(res.status).toBe(400);
            expect(res.body.error.code).toBe("VALIDATION_ERROR");
        }

        for (const path of [
            `/api/rooms/${roomId}/read`,
            `/api/rooms/${roomId}/unread`,
        ]) {
            const res = await auth(
                request(app).post(path).send({ unexpected: true }),
                alice,
            );
            expect(res.status).toBe(400);
            expect(res.body.error.code).toBe("VALIDATION_ERROR");
        }

        const unauthenticated = await request(app)
            .patch(`/api/rooms/${roomId}/preferences`)
            .send({ pinned: true });
        expect(unauthenticated.status).toBe(401);

        expect(await ConversationPreference.countDocuments()).toBe(0);
    });

    it("incrementa revisão e preserva timestamps originais em mutações idempotentes", async () => {
        const alice = await createUser("Alice", "alice-idem@test.com");
        const bob = await createUser("Bob", "bob-idem@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);
        const bobId = userIdOf(bob);

        const patch = (body: Record<string, boolean>) =>
            auth(
                request(app).patch(`/api/rooms/${roomId}/preferences`),
                bob,
            ).send(body);

        const pin1 = await patch({ pinned: true });
        expect(pin1.body.revision).toBe(1);
        const doc1 = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        const pinnedAt = doc1?.pinnedAt;
        expect(pinnedAt).toBeInstanceOf(Date);
        expect(doc1?.createdAt).toBeInstanceOf(Date);
        expect(doc1?.updatedAt).toBeInstanceOf(Date);

        await sleep(5);
        const pin2 = await patch({ pinned: true });
        expect(pin2.body.revision).toBe(2);
        expect(pin2.body.preferences.pinned).toBe(true);
        const doc2 = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(doc2?.pinnedAt?.getTime()).toBe(pinnedAt?.getTime());

        const mute1 = await patch({ muted: true });
        expect(mute1.body.revision).toBe(3);
        const doc3 = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        const mutedAt = doc3?.mutedAt;
        expect(mutedAt).toBeInstanceOf(Date);

        await sleep(5);
        const mute2 = await patch({ muted: true });
        expect(mute2.body.revision).toBe(4);
        const doc4 = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(doc4?.mutedAt?.getTime()).toBe(mutedAt?.getTime());
        expect(doc4?.pinnedAt?.getTime()).toBe(pinnedAt?.getTime());

        const archive1 = await patch({ archived: true });
        expect(archive1.body.revision).toBe(5);
        expect(archive1.body.preferences).toEqual({
            pinned: true,
            muted: true,
            archived: true,
            markedUnread: false,
        });
        const doc5 = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(doc5?.pinnedAt?.getTime()).toBe(pinnedAt?.getTime());
        expect(doc5?.archivedAt).toBeInstanceOf(Date);

        const unpin = await patch({ pinned: false });
        expect(unpin.body.revision).toBe(6);
        expect(unpin.body.preferences).toEqual({
            pinned: false,
            muted: true,
            archived: true,
            markedUnread: false,
        });
        const doc6 = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(doc6?.pinnedAt).toBeNull();
        expect(doc6?.mutedAt?.getTime()).toBe(mutedAt?.getTime());
        expect(doc6?.archivedAt).toBeInstanceOf(Date);

        const unArchive = await patch({ archived: false, muted: false });
        expect(unArchive.body.revision).toBe(7);
        expect(unArchive.body.preferences).toEqual({
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
        });
        expect(
            await ConversationPreference.countDocuments({
                userId: bobId,
                roomId,
            }),
        ).toBe(1);
    });

    it("mantém contagens, cursor monotônico e semântica de read/unread", async () => {
        const alice = await createUser("Alice", "alice-read@test.com");
        const bob = await createUser("Bob", "bob-read@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);
        const bobId = userIdOf(bob);

        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "normal",
            type: "text",
        });
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "mention",
            type: "text",
            mentions: [bob._id],
        });
        await Message.create({
            sender: null,
            room: room._id,
            content: "system",
            type: "system",
        });
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "deleted",
            type: "text",
            deleted: true,
        });
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "deletedForBob",
            type: "text",
            deletedFor: [bob._id],
        });
        await Message.create({
            sender: bob._id,
            room: room._id,
            content: "own",
            type: "text",
        });

        const initialList = await auth(request(app).get("/api/rooms"), bob);
        const initialRoom = initialList.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(initialRoom.unreadCount).toBe(2);
        expect(initialRoom.mentionUnreadCount).toBe(1);
        expect(initialRoom.preferences).toEqual({
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
        });
        expect(initialRoom.revision).toBe(0);

        const unread = await auth(
            request(app).post(`/api/rooms/${roomId}/unread`),
            bob,
        );
        expect(unread.status).toBe(200);
        expect(unread.body).toEqual({
            roomId,
            preferences: {
                pinned: false,
                muted: false,
                archived: false,
                markedUnread: true,
            },
            unreadCount: 2,
            mentionUnreadCount: 1,
            revision: 1,
        });
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId),
        ).toBeUndefined();

        await sleep(5);
        const read = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            bob,
        );
        expect(read.status).toBe(200);
        expect(read.body).toEqual({
            roomId,
            preferences: {
                pinned: false,
                muted: false,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 2,
        });
        const roomAfterRead = await findRoomDoc(roomId);
        const firstCursor = lastReadAtFor(roomAfterRead, bobId);
        expect(firstCursor).toBeInstanceOf(Date);
        expect(
            lastReadAtFor(roomAfterRead, userIdOf(alice)),
        ).toBeUndefined();
        expect(
            await Message.countDocuments({
                room: roomId,
                readBy: bob._id,
            }),
        ).toBe(0);
        expect(await ReadLog.countDocuments()).toBe(0);

        await sleep(5);
        const unreadAgain = await auth(
            request(app).post(`/api/rooms/${roomId}/unread`),
            bob,
        );
        expect(unreadAgain.body.preferences.markedUnread).toBe(true);
        expect(unreadAgain.body.unreadCount).toBe(0);
        expect(unreadAgain.body.mentionUnreadCount).toBe(0);
        expect(unreadAgain.body.revision).toBe(3);
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId)?.getTime(),
        ).toBe(firstCursor?.getTime());

        const future = new Date(Date.now() + 60_000);
        await Room.updateOne(
            { _id: roomId },
            { $set: { [`lastReadAt.${bobId}`]: future } },
        );

        const readAgain = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            bob,
        );
        expect(readAgain.body.preferences.markedUnread).toBe(false);
        expect(readAgain.body.revision).toBe(4);
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId)?.getTime(),
        ).toBe(future.getTime());

        const repeatRead = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            bob,
        );
        expect(repeatRead.body.revision).toBe(5);
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId)?.getTime(),
        ).toBe(future.getTime());

        const concurrent = await Promise.all(
            Array.from({ length: 4 }, () =>
                markConversationRead(bobId, roomId, null),
            ),
        );
        expect(
            new Set(concurrent.map((state) => state.revision)).size,
        ).toBe(4);
        expect(
            Math.max(...concurrent.map((state) => state.revision)),
        ).toBe(9);
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId)?.getTime(),
        ).toBe(future.getTime());
        expect(
            await ConversationPreference.countDocuments({
                userId: bobId,
                roomId,
            }),
        ).toBe(1);
    });

    it("enforça índice único e preserva campos não relacionados em mutações concorrentes", async () => {
        const alice = await createUser("Alice", "alice-conc@test.com");
        const bob = await createUser("Bob", "bob-conc@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);
        const bobId = userIdOf(bob);

        await ConversationPreference.init();
        await ConversationPreference.create({
            userId: bob._id,
            roomId: room._id,
        });
        await expect(
            ConversationPreference.create({
                userId: bob._id,
                roomId: room._id,
            }),
        ).rejects.toMatchObject({ code: 11000 });
        expect(
            await ConversationPreference.countDocuments({
                userId: bobId,
                roomId,
            }),
        ).toBe(1);

        await ConversationPreference.deleteMany({});
        const seed = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            bob,
        ).send({ pinned: true });
        expect(seed.body.revision).toBe(1);

        const [mute, archive, unread] = await Promise.all([
            auth(
                request(app).patch(`/api/rooms/${roomId}/preferences`),
                bob,
            ).send({ muted: true }),
            auth(
                request(app).patch(`/api/rooms/${roomId}/preferences`),
                bob,
            ).send({ archived: true }),
            auth(
                request(app).post(`/api/rooms/${roomId}/unread`),
                bob,
            ),
        ]);
        expect(mute.status).toBe(200);
        expect(archive.status).toBe(200);
        expect(unread.status).toBe(200);

        const doc = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(doc).toMatchObject({
            revision: 4,
        });
        expect(doc?.pinnedAt).toBeInstanceOf(Date);
        expect(doc?.mutedAt).toBeInstanceOf(Date);
        expect(doc?.archivedAt).toBeInstanceOf(Date);
        expect(doc?.markedUnreadAt).toBeInstanceOf(Date);
        expect(
            await ConversationPreference.countDocuments({
                userId: bobId,
                roomId,
            }),
        ).toBe(1);

        const revisions = [mute, archive, unread]
            .map((res) => res.body.revision as number)
            .sort((a, b) => a - b);
        expect(revisions).toEqual([2, 3, 4]);
    });

    it("serializa read/unread concorrentes no documento de preferência", async () => {
        const alice = await createUser("Alice", "alice-race@test.com");
        const bob = await createUser("Bob", "bob-race@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);
        const bobId = userIdOf(bob);
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "unread",
        });

        for (let iteration = 0; iteration < 2; iteration += 1) {
            await markConversationRead(bobId, roomId, null);
            const [unreadState, readState] = await Promise.all([
                markConversationUnread(bobId, roomId, null),
                markConversationRead(bobId, roomId, null),
            ]);
            expect(unreadState.revision).not.toBe(readState.revision);
            const higher =
                unreadState.revision > readState.revision
                    ? unreadState
                    : readState;
            const doc = await ConversationPreference.findOne({
                userId: bobId,
                roomId,
            }).lean();
            expect(doc?.revision).toBe(higher.revision);
            expect(Boolean(doc?.markedUnreadAt)).toBe(
                higher.preferences.markedUnread,
            );
            const cursor = lastReadAtFor(await findRoomDoc(roomId), bobId);
            expect(cursor).toBeInstanceOf(Date);
        }
    });

    it("falha na fase de cursor não altera cursor nem preferência", async () => {
        const alice = await createUser("Alice", "alice-fail1@test.com");
        const bob = await createUser("Bob", "bob-fail1@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);
        const bobId = userIdOf(bob);
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "unread",
        });

        const seed = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            bob,
        ).send({ pinned: true });
        expect(seed.body.revision).toBe(1);

        const cursorSpy = vi
            .spyOn(Room, "findOneAndUpdate")
            .mockRejectedValueOnce(new Error("cursor failure"));
        const res = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            bob,
        );
        cursorSpy.mockRestore();

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
            success: false,
            error: {
                code: "INTERNAL_SERVER_ERROR",
                message: "Failed to mark conversation as read.",
            },
        });
        const doc = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(doc?.revision).toBe(1);
        expect(doc?.markedUnreadAt).toBeNull();
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId),
        ).toBeUndefined();

        await sleep(50);
        const docAfterWait = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(docAfterWait?.revision).toBe(1);
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId),
        ).toBeUndefined();
    });

    it("exibe estado parcial após falha na fase de preferência e só repara em retry explícito", async () => {
        const alice = await createUser("Alice", "alice-fail2@test.com");
        const bob = await createUser("Bob", "bob-fail2@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const roomId = roomIdOf(room);
        const bobId = userIdOf(bob);
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "normal",
        });
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "mention",
            mentions: [bob._id],
        });

        const seed = await auth(
            request(app).patch(`/api/rooms/${roomId}/preferences`),
            bob,
        ).send({ pinned: true });
        expect(seed.body.revision).toBe(1);
        const markUnread = await auth(
            request(app).post(`/api/rooms/${roomId}/unread`),
            bob,
        );
        expect(markUnread.body.revision).toBe(2);
        expect(markUnread.body.preferences.markedUnread).toBe(true);
        expect(markUnread.body.unreadCount).toBe(2);
        expect(markUnread.body.mentionUnreadCount).toBe(1);

        const prefSpy = vi
            .spyOn(ConversationPreference, "findOneAndUpdate")
            .mockRejectedValueOnce(new Error("preference failure"));
        const failed = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            bob,
        );
        prefSpy.mockRestore();

        expect(failed.status).toBe(500);
        expect(failed.body.success).toBe(false);
        expect(failed.body.error.code).toBe("INTERNAL_SERVER_ERROR");

        const cursorAfterFailure = lastReadAtFor(
            await findRoomDoc(roomId),
            bobId,
        );
        expect(cursorAfterFailure).toBeInstanceOf(Date);
        const docAfterFailure = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(docAfterFailure?.revision).toBe(2);
        expect(docAfterFailure?.markedUnreadAt).toBeInstanceOf(Date);
        expect(docAfterFailure?.pinnedAt).toBeInstanceOf(Date);

        const partialSnapshot = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        const partialRoom = partialSnapshot.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(partialRoom).toMatchObject({
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: true,
            },
            revision: 2,
            unreadCount: 0,
            mentionUnreadCount: 0,
        });

        await sleep(50);
        const secondSnapshot = await auth(
            request(app).get("/api/rooms"),
            bob,
        );
        const secondRoom = secondSnapshot.body.find(
            (item: { _id: string }) => item._id === roomId,
        );
        expect(secondRoom.revision).toBe(2);
        expect(secondRoom.preferences.markedUnread).toBe(true);
        expect(secondRoom.unreadCount).toBe(0);
        const docBeforeRetry = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(docBeforeRetry?.revision).toBe(2);
        expect(
            lastReadAtFor(await findRoomDoc(roomId), bobId)?.getTime(),
        ).toBe(cursorAfterFailure?.getTime());

        const retry = await auth(
            request(app).post(`/api/rooms/${roomId}/read`),
            bob,
        );
        expect(retry.status).toBe(200);
        expect(retry.body).toEqual({
            roomId,
            preferences: {
                pinned: true,
                muted: false,
                archived: false,
                markedUnread: false,
            },
            unreadCount: 0,
            mentionUnreadCount: 0,
            revision: 3,
        });
        const docAfterRetry = await ConversationPreference.findOne({
            userId: bobId,
            roomId,
        }).lean();
        expect(docAfterRetry?.revision).toBe(3);
        expect(docAfterRetry?.markedUnreadAt).toBeNull();
        expect(docAfterRetry?.pinnedAt).toBeInstanceOf(Date);
        const cursorAfterRetry = lastReadAtFor(
            await findRoomDoc(roomId),
            bobId,
        );
        expect(cursorAfterRetry).toBeInstanceOf(Date);
        expect(cursorAfterRetry!.getTime()).toBeGreaterThanOrEqual(
            cursorAfterFailure!.getTime(),
        );
    });

    it("inclui salas arquivadas no GET mantendo a ordem base", async () => {
        const alice = await createUser("Alice", "alice-order@test.com");
        const bob = await createUser("Bob", "bob-order@test.com");
        const older = await Room.create({
            type: "group",
            name: "Old",
            participants: [alice._id, bob._id],
            lastMessageAt: new Date(Date.now() - 60_000),
        });
        const newer = await Room.create({
            type: "group",
            name: "New",
            participants: [alice._id, bob._id],
            lastMessageAt: new Date(),
        });

        const archive = await auth(
            request(app).patch(
                `/api/rooms/${roomIdOf(older)}/preferences`,
            ),
            alice,
        ).send({ archived: true });
        expect(archive.status).toBe(200);

        const list = await auth(request(app).get("/api/rooms"), alice);
        expect(
            list.body.map((item: { _id: string }) => item._id),
        ).toEqual([roomIdOf(newer), roomIdOf(older)]);
        expect(list.body[1].preferences.archived).toBe(true);
    });

    it("carrega preferências em lote no GET com uma única consulta", async () => {
        const alice = await createUser("Alice", "alice-batch@test.com");
        const bob = await createUser("Bob", "bob-batch@test.com");
        const rooms = await Promise.all(
            ["One", "Two", "Three"].map((name) =>
                Room.create({
                    type: "group",
                    name,
                    participants: [alice._id, bob._id],
                }),
            ),
        );
        await ConversationPreference.create({
            userId: alice._id,
            roomId: rooms[0]._id,
            pinnedAt: new Date(),
            revision: 4,
        });

        const findSpy = vi.spyOn(ConversationPreference, "find");
        const res = await auth(request(app).get("/api/rooms"), alice);
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(3);
        expect(findSpy).toHaveBeenCalledTimes(1);
        const filter = findSpy.mock.calls[0]?.[0] as {
            userId?: unknown;
            roomId?: { $in?: unknown[] };
        };
        expect(String(filter.userId)).toBe(userIdOf(alice));
        expect(filter.roomId?.$in).toHaveLength(3);
        const one = res.body.find(
            (item: { _id: string }) => item._id === roomIdOf(rooms[0]),
        );
        expect(one.preferences.pinned).toBe(true);
        expect(one.revision).toBe(4);
    });
});
