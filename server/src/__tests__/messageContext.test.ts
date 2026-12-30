import {
    afterAll,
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
import messageRoutes from "../routes/messages";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { blockUserService } from "../services/user";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import type { MessageContextPayload } from "../../../shared/types";

vi.mock("../services/email", () => ({
    sendEmailChangeConfirmation: vi.fn().mockResolvedValue(undefined),
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendAlreadyRegisteredEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
}));

let app: express.Express;
let counter = 0;

function createApp() {
    const instance = express();
    instance.use(express.json());
    instance.use("/api/messages", messageRoutes);
    instance.use(errorHandler);
    return instance;
}

async function createUser(name: string) {
    counter += 1;
    return User.create({
        name,
        email: `${name.toLowerCase()}-${counter}-ctx@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function tokenOf(user: { _id: unknown }) {
    return signAccessToken(
        String(user._id),
        String(new mongoose.Types.ObjectId()),
    );
}

function auth(req: request.Test, user: { _id: unknown }) {
    return req.set("Authorization", `Bearer ${tokenOf(user)}`);
}

async function seedMessages(
    roomId: mongoose.Types.ObjectId,
    senderId: mongoose.Types.ObjectId,
    count: number,
) {
    const base = Date.now() - 1_000_000;
    const docs = Array.from({ length: count }, (_, index) => ({
        _id: new mongoose.Types.ObjectId(),
        sender: senderId,
        room: roomId,
        content: `msg-${index}`,
        type: "text",
        deleted: false,
        deletedFor: [],
        edited: false,
        reactions: {},
        attachments: [],
        readBy: [],
        mentions: [],
        parentMessage: null,
        clientMessageId: null,
        createdAt: new Date(base + index * 1000),
        updatedAt: new Date(base + index * 1000),
        __v: 0,
    }));
    await Message.collection.insertMany(docs);
    return docs;
}

beforeAll(async () => {
    await startTestDb();
    app = createApp();
});

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
    counter = 0;
    app = createApp();
});

describe("GET /api/messages/:roomId/context", () => {
    it("requires auth and validates roomId, messageId and strict query", async () => {
        const alice = await createUser("CtxValA");
        const bob = await createUser("CtxValB");
        const room = await Room.create({
            type: "group",
            name: "CtxVal",
            participants: [alice._id, bob._id],
        });
        const [message] = await seedMessages(room._id, alice._id, 1);

        const noAuth = await request(app).get(
            `/api/messages/${room._id}/context?messageId=${message._id}`,
        );
        expect(noAuth.status).toBe(401);

        const invalidUrls = [
            `/api/messages/not-an-id/context?messageId=${message._id}`,
            `/api/messages/${room._id}/context`,
            `/api/messages/${room._id}/context?messageId=bad`,
            `/api/messages/${room._id}/context?messageId=${message._id}&limit=10`,
            `/api/messages/${room._id}/context?messageId=${message._id}&extra=1`,
        ];
        for (const url of invalidUrls) {
            const response = await auth(request(app).get(url), alice);
            expect(response.status, url).toBe(400);
            expect(response.body).toMatchObject({
                success: false,
                error: { code: "VALIDATION_ERROR" },
            });
        }
    });

    it("returns 25 older + target + 25 newer ascending with flags and populated shapes", async () => {
        const alice = await createUser("CtxA");
        const bob = await createUser("CtxB");
        const room = await Room.create({
            type: "group",
            name: "CtxGroup",
            participants: [alice._id, bob._id],
        });
        const docs = await seedMessages(room._id, bob._id, 60);
        const target = docs[30];
        await Message.collection.updateOne(
            { _id: target._id },
            {
                $set: {
                    parentMessage: docs[0]._id,
                    attachments: [
                        {
                            url: "https://example.com/file.png",
                            filename: "file.png",
                            mimetype: "image/png",
                            size: 123,
                            publicId: "ctx-file",
                        },
                    ],
                },
            },
        );

        const response = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${target._id}`,
            ),
            alice,
        );
        expect(response.status).toBe(200);
        const body = response.body as MessageContextPayload;
        expect(Object.keys(body).sort()).toEqual(
            ["hasMoreNewer", "hasMoreOlder", "messages"].sort(),
        );
        expect(body.hasMoreOlder).toBe(true);
        expect(body.hasMoreNewer).toBe(true);
        expect(body.messages).toHaveLength(51);
        const contents = body.messages.map((message) => message.content);
        expect(contents).toEqual(
            Array.from({ length: 51 }, (_, index) => `msg-${index + 5}`),
        );
        const ids = body.messages.map((message) => message._id as string);
        expect(ids).toEqual([...ids].sort((a, b) => (a < b ? -1 : 1)));

        const targetPayload = body.messages[25];
        expect(targetPayload).toMatchObject({
            _id: String(target._id),
            room: String(room._id),
            content: "msg-30",
            sender: {
                _id: String(bob._id),
                name: "CtxB",
                publicId: expect.any(String),
                avatar: "",
                status: "",
            },
            attachments: [
                {
                    url: "https://example.com/file.png",
                    filename: "file.png",
                    mimetype: "image/png",
                    size: 123,
                    publicId: "ctx-file",
                },
            ],
        });
        expect(targetPayload.parentMessage).toMatchObject({
            _id: String(docs[0]._id),
            content: "msg-0",
        });
        expect(body.messages[0].content).toBe("msg-5");
        expect(body.messages[50].content).toBe("msg-55");

        // Target at the start.
        const atStart = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[0]._id}`,
            ),
            alice,
        );
        expect(atStart.status).toBe(200);
        const startBody = atStart.body as MessageContextPayload;
        expect(startBody.messages).toHaveLength(26);
        expect(startBody.messages[0].content).toBe("msg-0");
        expect(startBody.messages[1].content).toBe("msg-1");
        expect(startBody.hasMoreOlder).toBe(false);
        expect(startBody.hasMoreNewer).toBe(true);

        // Target at the end.
        const atEnd = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[59]._id}`,
            ),
            alice,
        );
        expect(atEnd.status).toBe(200);
        const endBody = atEnd.body as MessageContextPayload;
        expect(endBody.messages).toHaveLength(26);
        expect(endBody.messages[25].content).toBe("msg-59");
        expect(endBody.messages[0].content).toBe("msg-34");
        expect(endBody.hasMoreOlder).toBe(true);
        expect(endBody.hasMoreNewer).toBe(false);
    });

    it("returns a small room unbounded by surrounding history with both flags false", async () => {
        const alice = await createUser("SmallA");
        const bob = await createUser("SmallB");
        const room = await Room.create({
            type: "group",
            name: "Small",
            participants: [alice._id, bob._id],
        });
        const docs = await seedMessages(room._id, bob._id, 3);
        const response = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[1]._id}`,
            ),
            alice,
        );
        expect(response.status).toBe(200);
        const body = response.body as MessageContextPayload;
        expect(body.messages.map((m) => m.content)).toEqual([
            "msg-0",
            "msg-1",
            "msg-2",
        ]);
        expect(body.hasMoreOlder).toBe(false);
        expect(body.hasMoreNewer).toBe(false);
    });

    it("applies deleted, system and deletedFor visibility in both context queries before limits", async () => {
        const alice = await createUser("CtxVisA");
        const bob = await createUser("CtxVisB");
        const room = await Room.create({
            type: "group",
            name: "CtxVisibility",
            participants: [alice._id, bob._id],
        });
        const docs = await seedMessages(room._id, bob._id, 60);
        const target = docs[30];

        await Message.collection.updateOne(
            { _id: docs[10]._id },
            { $set: { deleted: true } },
        );
        await Message.collection.updateOne(
            { _id: docs[11]._id },
            { $set: { type: "system" } },
        );
        await Message.collection.updateOne(
            { _id: docs[12]._id },
            { $set: { deletedFor: [alice._id] } },
        );
        await Message.collection.updateOne(
            { _id: docs[40]._id },
            { $set: { deleted: true } },
        );
        await Message.collection.updateOne(
            { _id: docs[41]._id },
            { $set: { type: "system" } },
        );
        await Message.collection.updateOne(
            { _id: docs[42]._id },
            { $set: { deletedFor: [alice._id] } },
        );

        const findSpy = vi.spyOn(Message, "find");
        const capturedFilters: unknown[] = [];
        let response: Awaited<ReturnType<typeof auth>>;
        try {
            response = await auth(
                request(app).get(
                    `/api/messages/${room._id}/context?messageId=${target._id}`,
                ),
                alice,
            );
            for (const [filter] of findSpy.mock.calls) {
                capturedFilters.push(filter);
            }
        } finally {
            findSpy.mockRestore();
        }

        expect(response.status).toBe(200);
        const body = response.body as MessageContextPayload;
        const expectedOlder = [2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29];
        const expectedNewer = [31, 32, 33, 34, 35, 36, 37, 38, 39, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58];
        expect(body.messages.map((m) => m.content)).toEqual(
            [...expectedOlder, 30, ...expectedNewer].map((index) => `msg-${index}`),
        );
        expect(body.messages[25]._id).toBe(String(target._id));
        expect(body.hasMoreOlder).toBe(true);
        expect(body.hasMoreNewer).toBe(true);

        const hiddenContents = [
            "msg-10",
            "msg-11",
            "msg-12",
            "msg-40",
            "msg-41",
            "msg-42",
        ];
        for (const hidden of hiddenContents) {
            expect(body.messages.map((m) => m.content)).not.toContain(hidden);
        }

        expect(capturedFilters).toHaveLength(2);
        for (const filter of capturedFilters) {
            expect(filter).toMatchObject({
                room: String(room._id),
                deletedFor: { $ne: String(alice._id) },
                deleted: { $ne: true },
                type: { $ne: "system" },
            });
        }
    });

    it("excludes deleted, system and deletedFor surrounding messages and rejects invisible targets", async () => {
        const alice = await createUser("VisA");
        const bob = await createUser("VisB");
        const carol = await createUser("VisC");
        const room = await Room.create({
            type: "group",
            name: "Vis",
            participants: [alice._id, bob._id],
        });
        const otherRoom = await Room.create({
            type: "group",
            name: "VisOther",
            participants: [alice._id, bob._id],
        });
        const docs = await seedMessages(room._id, bob._id, 4);
        const [foreignMessage] = await seedMessages(otherRoom._id, bob._id, 1);
        const deleted = await Message.create({
            sender: bob._id,
            room: room._id,
            content: "deleted",
            deleted: true,
        });
        const deletedForAlice = await Message.create({
            sender: bob._id,
            room: room._id,
            content: "hidden for alice",
            deletedFor: [alice._id],
        });
        const system = await Message.create({
            sender: null,
            room: room._id,
            content: "system message",
            type: "system",
        });

        // Surrounding deletedFor is excluded for caller but visible for other member.
        const aliceContext = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[2]._id}`,
            ),
            alice,
        );
        expect(aliceContext.status).toBe(200);
        expect(
            (aliceContext.body as MessageContextPayload).messages.map(
                (m) => m.content,
            ),
        ).toEqual(["msg-0", "msg-1", "msg-2", "msg-3"]);

        const bobContext = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[2]._id}`,
            ),
            bob,
        );
        expect(bobContext.status).toBe(200);
        expect(
            (bobContext.body as MessageContextPayload).messages.map(
                (m) => m.content,
            ),
        ).toEqual(["msg-0", "msg-1", "msg-2", "msg-3", "hidden for alice"]);

        const notFoundTargets = [
            { roomId: String(room._id), messageId: String(foreignMessage._id) },
            { roomId: String(room._id), messageId: String(deleted._id) },
            {
                roomId: String(room._id),
                messageId: String(deletedForAlice._id),
            },
            { roomId: String(room._id), messageId: String(system._id) },
            {
                roomId: String(room._id),
                messageId: String(new mongoose.Types.ObjectId()),
            },
        ];
        for (const target of notFoundTargets) {
            const response = await auth(
                request(app).get(
                    `/api/messages/${target.roomId}/context?messageId=${target.messageId}`,
                ),
                alice,
            );
            expect(response.status, JSON.stringify(target)).toBe(404);
            expect(response.body).toEqual({
                success: false,
                error: {
                    code: "NOT_FOUND",
                    message: "Message not found.",
                },
            });
        }

        const missingRoom = await auth(
            request(app).get(
                `/api/messages/${new mongoose.Types.ObjectId()}/context?messageId=${docs[0]._id}`,
            ),
            alice,
        );
        expect(missingRoom.status).toBe(404);
        expect(missingRoom.body).toEqual({
            success: false,
            error: { code: "NOT_FOUND", message: "Room not found." },
        });

        const nonParticipant = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[0]._id}`,
            ),
            carol,
        );
        expect(nonParticipant.status).toBe(403);
        expect(nonParticipant.body).toEqual({
            success: false,
            error: { code: "FORBIDDEN", message: "Acesso negado." },
        });
    });

    it("hides blocked direct rooms and missing rooms with generic 404", async () => {
        const alice = await createUser("BlockCtxA");
        const bob = await createUser("BlockCtxB");
        const room = await Room.create({
            type: "direct",
            participants: [alice._id, bob._id],
        });
        const [message] = await seedMessages(room._id, bob._id, 1);
        await blockUserService(String(alice._id), String(bob._id));

        for (const user of [alice, bob]) {
            const response = await auth(
                request(app).get(
                    `/api/messages/${room._id}/context?messageId=${message._id}`,
                ),
                user,
            );
            expect(response.status).toBe(404);
            expect(response.body).toEqual({
                success: false,
                error: {
                    code: "NOT_FOUND",
                    message: "Room not found.",
                },
            });
        }

        const missingRoom = await auth(
            request(app).get(
                `/api/messages/${new mongoose.Types.ObjectId()}/context?messageId=${message._id}`,
            ),
            alice,
        );
        expect(missingRoom.status).toBe(404);
        expect(missingRoom.body.error.message).toBe("Room not found.");
    });

    it("does not shadow existing history and thread endpoints", async () => {
        const alice = await createUser("RegA");
        const bob = await createUser("RegB");
        const room = await Room.create({
            type: "group",
            name: "Regression",
            participants: [alice._id, bob._id],
        });
        const docs = await seedMessages(room._id, bob._id, 5);

        const history = await auth(
            request(app).get(`/api/messages/${room._id}?limit=2`),
            alice,
        );
        expect(history.status).toBe(200);
        expect(history.body.hasMore).toBe(true);
        expect(history.body.messages).toHaveLength(2);
        expect(history.body.messages.map((m: { content: string }) => m.content)).toEqual([
            "msg-3",
            "msg-4",
        ]);

        const thread = await auth(
            request(app).get(
                `/api/messages/${room._id}/thread/${docs[0]._id}`,
            ),
            alice,
        );
        expect(thread.status).toBe(200);

        const context = await auth(
            request(app).get(
                `/api/messages/${room._id}/context?messageId=${docs[2]._id}`,
            ),
            alice,
        );
        expect(context.status).toBe(200);
        expect(context.body.messages).toHaveLength(5);
    });
});
