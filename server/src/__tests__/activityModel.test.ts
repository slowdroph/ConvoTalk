import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import Activity, { ACTIVITY_TTL_SECONDS } from "../models/Activity";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

async function createUser(name: string) {
    return User.create({
        name,
        email: `${name.toLowerCase()}-${Date.now()}-${Math.random()}@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function walkExplain(
    value: unknown,
    callback: (stage: string, indexName?: string) => void,
) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
        for (const item of value) walkExplain(item, callback);
        return;
    }
    const record = value as Record<string, unknown>;
    if (typeof record.stage === "string") {
        callback(
            record.stage,
            typeof record.indexName === "string" ? record.indexName : undefined,
        );
    }
    for (const [key, child] of Object.entries(record)) {
        if (key === "executionStats" || key === "allPlansExecution") continue;
        walkExplain(child, callback);
    }
}

function planDetails(explain: unknown) {
    const stages: string[] = [];
    const indexes: string[] = [];
    const winningPlan =
        (explain as { queryPlanner?: { winningPlan?: unknown } }).queryPlanner
            ?.winningPlan ?? explain;
    walkExplain(winningPlan, (stage, indexName) => {
        stages.push(stage);
        if (indexName) indexes.push(indexName);
    });
    return { stages, indexes };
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

describe("Activity model and indexes", () => {
    it("declares required index metadata including unique and TTL", async () => {
        await Activity.init();
        const indexes = await Activity.collection.indexes();

        const dedupe = indexes.find(
            (index) =>
                JSON.stringify(index.key) ===
                JSON.stringify({ recipient: 1, dedupeKey: 1 }),
        );
        expect(dedupe).toBeDefined();
        expect(dedupe?.unique).toBe(true);

        const list = indexes.find(
            (index) =>
                JSON.stringify(index.key) ===
                JSON.stringify({ recipient: 1, createdAt: -1, _id: -1 }),
        );
        expect(list).toBeDefined();

        const unread = indexes.find(
            (index) =>
                JSON.stringify(index.key) ===
                JSON.stringify({
                    recipient: 1,
                    readAt: 1,
                    createdAt: -1,
                    _id: -1,
                }),
        );
        expect(unread).toBeDefined();

        const ttl = indexes.find(
            (index) => JSON.stringify(index.key) === JSON.stringify({ createdAt: 1 }),
        );
        expect(ttl).toBeDefined();
        expect(ttl?.expireAfterSeconds).toBe(ACTIVITY_TTL_SECONDS);
        expect(ttl?.expireAfterSeconds).toBe(7776000);
    });

    it("enforces schema fields, enums, maxlength and stores no snapshots", async () => {
        const recipient = await createUser("Recipient");
        const actor = await createUser("Actor");
        const room = await Room.create({
            type: "group",
            name: "Group",
            participants: [recipient._id, actor._id],
        });
        const message = await Message.create({
            sender: actor._id,
            room: room._id,
            content: "secret content",
        });

        const schemaPaths = Object.keys(Activity.schema.paths);
        expect(schemaPaths).not.toContain("content");
        expect(schemaPaths).not.toContain("preview");
        expect(schemaPaths).not.toContain("snapshot");

        await expect(
            Activity.create({
                actor: actor._id,
                type: "mention",
                room: room._id,
                message: message._id,
                dedupeKey: "mention:1",
            }),
        ).rejects.toThrow();

        await expect(
            Activity.create({
                recipient: recipient._id,
                actor: actor._id,
                type: "unknown" as "mention",
                room: room._id,
                message: message._id,
                dedupeKey: "unknown:1",
            }),
        ).rejects.toThrow();

        await expect(
            Activity.create({
                recipient: recipient._id,
                actor: actor._id,
                type: "mention",
                room: room._id,
                message: message._id,
                dedupeKey: "x".repeat(161),
            }),
        ).rejects.toThrow();

        await expect(
            Activity.create({
                recipient: recipient._id,
                actor: actor._id,
                type: "reply",
                room: room._id,
                message: message._id,
                dedupeKey: "reply:1",
            }),
        ).resolves.toBeDefined();

        const stored = await Activity.findOne({ dedupeKey: "reply:1" }).lean();
        expect(stored).not.toBeNull();
        expect(stored?.readAt).toBeNull();
        expect(stored?.callType ?? null).toBeNull();
        expect(
            Object.keys(stored as unknown as Record<string, unknown>).filter((key) =>
                ["content", "preview", "snapshot", "name", "email"].includes(key),
            ),
        ).toEqual([]);
    });

    it("enforces unique recipient + dedupeKey and allows same key for another recipient", async () => {
        const recipientA = await createUser("RecipientA");
        const recipientB = await createUser("RecipientB");
        const actor = await createUser("Actor");
        const room = await Room.create({
            type: "group",
            name: "Unique",
            participants: [recipientA._id, recipientB._id, actor._id],
        });

        const base = {
            actor: actor._id,
            type: "group_added" as const,
            room: room._id,
            dedupeKey: `group_added:${room._id}:x`,
        };

        await Activity.create({ ...base, recipient: recipientA._id });
        await expect(
            Activity.create({ ...base, recipient: recipientA._id }),
        ).rejects.toMatchObject({ code: 11000 });

        await expect(
            Activity.create({ ...base, recipient: recipientB._id }),
        ).resolves.toBeDefined();
        expect(await Activity.countDocuments()).toBe(2);
    });

    it("uses the proposed unread index without blocking sort for unread count batches", async () => {
        const recipient = await createUser("Unread");
        const actor = await createUser("Actor");
        const room = await Room.create({
            type: "group",
            name: "Index",
            participants: [recipient._id, actor._id],
        });
        const docs = Array.from({ length: 10 }, (_, index) => ({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added" as const,
            room: room._id,
            dedupeKey: `group_added:${room._id}:${index}`,
            createdAt: new Date(Date.now() - index * 1000),
        }));
        const readDocs = Array.from({ length: 200 }, (_, index) => ({
            recipient: recipient._id,
            actor: actor._id,
            type: "group_added" as const,
            room: room._id,
            dedupeKey: `group_added:read:${room._id}:${index}`,
            createdAt: new Date(Date.now() - 60_000 - index * 1000),
            readAt: new Date(Date.now() - 30_000),
        }));
        await Activity.collection.insertMany(
            [...docs, ...readDocs].map((doc) => ({
                ...doc,
                message: null,
                friendship: null,
                callType: null,
                readAt: "readAt" in doc ? doc.readAt : null,
                updatedAt: doc.createdAt,
            })),
        );

        const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const explain = (await Activity.find({
            recipient: recipient._id,
            readAt: null,
            createdAt: { $gte: cutoff },
        })
            .select("_id recipient actor type room message friendship callType createdAt readAt")
            .sort({ createdAt: -1, _id: -1 })
            .limit(100)
            .explain("executionStats")) as unknown;

        const { stages, indexes } = planDetails(explain);
        expect(indexes).toContain(
            "recipient_1_readAt_1_createdAt_-1__id_-1",
        );
        expect(stages).toContain("IXSCAN");
        expect(stages).not.toContain("SORT");

        const cursor = {
            createdAt: docs[4].createdAt,
            id: new mongoose.Types.ObjectId(),
        };
        const olderBranchExplain = (await Activity.find({
            recipient: recipient._id,
            readAt: null,
            createdAt: { $gte: cutoff, $lt: cursor.createdAt },
        })
            .sort({ createdAt: -1, _id: -1 })
            .limit(100)
            .explain("executionStats")) as unknown;
        const olderBranchDetails = planDetails(olderBranchExplain);
        expect(olderBranchDetails.indexes).toContain(
            "recipient_1_readAt_1_createdAt_-1__id_-1",
        );
        expect(olderBranchDetails.stages).toContain("IXSCAN");
        expect(olderBranchDetails.stages).not.toContain("SORT");

        const tieBranchExplain = (await Activity.find({
            recipient: recipient._id,
            readAt: null,
            createdAt: cursor.createdAt,
            _id: { $lt: cursor.id },
        })
            .sort({ createdAt: -1, _id: -1 })
            .limit(100)
            .explain("executionStats")) as unknown;
        const tieBranchDetails = planDetails(tieBranchExplain);
        expect(
            tieBranchDetails.indexes.some((name) =>
                [
                    "recipient_1_readAt_1_createdAt_-1__id_-1",
                    "recipient_1_createdAt_-1__id_-1",
                ].includes(name),
            ),
        ).toBe(true);
        expect(tieBranchDetails.stages).toContain("IXSCAN");
        expect(tieBranchDetails.stages).not.toContain("SORT");
    });
});
