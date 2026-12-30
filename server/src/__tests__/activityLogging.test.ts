import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import type { Server as SocketIOServer } from "socket.io";
import Activity from "../models/Activity";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import { generatePublicId } from "../utils/publicId";
import { addUserSocket, removeUserSocket } from "../socket/onlineUsers";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

const logMocks = vi.hoisted(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
}));

vi.mock("../config/logger", () => ({
    childLogger: () => logMocks,
    logger: logMocks,
}));

import {
    emitActivityNew,
    recordActivity,
    recordAndEmitActivity,
} from "../services/activity";

const ALLOWED_WRITE_FIELDS = new Set([
    "activityType",
    "source",
    "sourceId",
    "attempt",
    "attempts",
    "maxAttempts",
    "retryOutcome",
    "outcome",
    "errorName",
    "errorCode",
]);

async function createUser(name: string) {
    return User.create({
        name,
        email: `${name.toLowerCase()}-${Date.now()}-${Math.random()}@test.com`,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function findCall(event: string) {
    const all = [
        ...logMocks.info.mock.calls,
        ...logMocks.warn.mock.calls,
        ...logMocks.error.mock.calls,
        ...logMocks.debug.mock.calls,
    ];
    return all.find((call) => call[1] === event) as
        | [Record<string, unknown>, string]
        | undefined;
}

function callsFor(event: string) {
    const all = [
        ...logMocks.info.mock.calls,
        ...logMocks.warn.mock.calls,
        ...logMocks.error.mock.calls,
        ...logMocks.debug.mock.calls,
    ];
    return all.filter((call) => call[1] === event) as Array<
        [Record<string, unknown>, string]
    >;
}

function assertSafeFields(fields: Record<string, unknown>) {
    for (const key of Object.keys(fields)) {
        expect(ALLOWED_WRITE_FIELDS.has(key)).toBe(true);
    }
    const serialized = JSON.stringify(fields);
    expect(serialized).not.toContain("SECRET_");
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("jwt");
    expect(serialized).not.toContain("stack");
}

function retryableError(secret = "SECRET_RETRY_PAYLOAD") {
    const error = new Error(secret) as Error & {
        code?: number;
        stack?: string;
    };
    error.name = "MongoNetworkError";
    error.code = 6;
    return error;
}

function nonRetryableError(secret = "SECRET_NONRETRY_PAYLOAD") {
    const error = new Error(secret) as Error & {
        code?: number;
        stack?: string;
    };
    error.name = "MongoServerError";
    error.code = 121;
    return error;
}

function duplicateError() {
    const error = new Error("SECRET_DUPLICATE") as Error & {
        code?: number;
    };
    error.name = "MongoServerError";
    error.code = 11000;
    return error;
}

beforeAll(async () => {
    await startTestDb();
});

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
    logMocks.info.mockClear();
    logMocks.warn.mockClear();
    logMocks.error.mockClear();
    logMocks.debug.mockClear();
    vi.restoreAllMocks();
});

async function baseInput() {
    const recipient = await createUser("Recipient");
    const actor = await createUser("Actor");
    const room = await Room.create({
        type: "group",
        participants: [recipient._id, actor._id],
    });
    return {
        recipient,
        actor,
        room,
        input: {
            recipient: String(recipient._id),
            actor: String(actor._id),
            type: "group_added" as const,
            room: String(room._id),
            dedupeKey: `group_added:${room._id}:${recipient._id}`,
            source: "group_added" as const,
            sourceId: String(room._id),
        },
    };
}

describe("activity write logging and reliability", () => {
    it("logs duplicate 11000 as deduped without retry or error log", async () => {
        const recipient = await createUser("RecipientDup");
        const actor = await createUser("ActorDup");
        const room = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        const input = {
            recipient: String(recipient._id),
            actor: String(actor._id),
            type: "group_added" as const,
            room: String(room._id),
            dedupeKey: `group_added:${room._id}:${recipient._id}`,
            source: "group_added" as const,
            sourceId: String(room._id),
        };

        expect((await recordActivity(input)).status).toBe("created");
        expect((await recordActivity(input)).status).toBe("deduped");
        expect(await Activity.countDocuments()).toBe(1);

        const duplicate = findCall("activity_write_duplicate");
        expect(duplicate).toBeDefined();
        expect(duplicate?.[0]).toMatchObject({
            activityType: "group_added",
            source: "group_added",
            sourceId: String(room._id),
            attempt: 1,
            outcome: "deduped",
        });
        assertSafeFields(duplicate![0]);
        expect(
            [...logMocks.warn.mock.calls, ...logMocks.error.mock.calls],
        ).toHaveLength(0);
    });

    it("retries once on a transient error and logs retry plus recovery", async () => {
        const { input } = await baseInput();
        const realCreate = Activity.create.bind(Activity);
        vi.spyOn(Activity, "create")
            .mockRejectedValueOnce(retryableError())
            .mockImplementationOnce(
                ((...args: Parameters<typeof realCreate>) =>
                    realCreate(...args)) as unknown as typeof Activity.create,
            );

        const result = await recordActivity(input);
        expect(result.status).toBe("created");
        expect(await Activity.countDocuments()).toBe(1);

        expect(logMocks.warn).toHaveBeenCalledTimes(1);
        const retry = findCall("activity_write_retry");
        expect(retry).toBeDefined();
        expect(retry?.[0]).toMatchObject({
            activityType: "group_added",
            source: "group_added",
            sourceId: input.sourceId,
            attempt: 1,
            maxAttempts: 2,
            errorName: "MongoNetworkError",
            errorCode: 6,
        });
        assertSafeFields(retry![0]);

        const recovered = findCall("activity_write_recovered");
        expect(recovered).toBeDefined();
        expect(recovered?.[0]).toEqual({
            activityType: "group_added",
            source: "group_added",
            sourceId: input.sourceId,
            attempts: 2,
            maxAttempts: 2,
            retryOutcome: "succeeded",
        });
        expect(logMocks.error).not.toHaveBeenCalled();
    });

    it("stops after two attempts and logs a retry-exhausted failure", async () => {
        const { input } = await baseInput();
        const createSpy = vi
            .spyOn(Activity, "create")
            .mockRejectedValue(retryableError());

        const result = await recordActivity(input);
        expect(result.status).toBe("failed");
        expect(createSpy).toHaveBeenCalledTimes(2);
        expect(await Activity.countDocuments()).toBe(0);

        const failed = findCall("activity_write_failed");
        expect(failed).toBeDefined();
        expect(failed?.[0]).toMatchObject({
            activityType: "group_added",
            source: "group_added",
            sourceId: input.sourceId,
            attempts: 2,
            maxAttempts: 2,
            retryOutcome: "failed",
            outcome: "failed",
            errorName: "MongoNetworkError",
            errorCode: 6,
        });
        assertSafeFields(failed![0]);
        expect(findCall("activity_write_retry")).toBeDefined();
    });

    it("does not retry a non-retryable error", async () => {
        const { input } = await baseInput();
        const createSpy = vi
            .spyOn(Activity, "create")
            .mockRejectedValue(nonRetryableError());

        const result = await recordActivity(input);
        expect(result.status).toBe("failed");
        expect(createSpy).toHaveBeenCalledTimes(1);

        const failed = findCall("activity_write_failed");
        expect(failed?.[0]).toMatchObject({
            attempts: 1,
            maxAttempts: 2,
            retryOutcome: "non_retryable",
            outcome: "failed",
            errorName: "MongoServerError",
            errorCode: 121,
        });
        assertSafeFields(failed![0]);
        expect(findCall("activity_write_retry")).toBeUndefined();
    });

    it("treats duplicate 11000 on the retry attempt as deduped success", async () => {
        const { input } = await baseInput();
        vi.spyOn(Activity, "create")
            .mockRejectedValueOnce(retryableError())
            .mockRejectedValueOnce(duplicateError());

        const result = await recordActivity(input);
        expect(result.status).toBe("deduped");
        expect(logMocks.error).not.toHaveBeenCalled();
        expect(logMocks.warn.mock.calls.map((call) => call[1])).toEqual([
            "activity_write_retry",
        ]);
        const duplicate = callsFor("activity_write_duplicate")[0];
        expect(duplicate).toBeDefined();
        expect(duplicate[0]).toMatchObject({
            attempt: 2,
            outcome: "deduped",
            errorName: "MongoServerError",
            errorCode: 11000,
        });
        assertSafeFields(duplicate[0]);
    });

    it("rejects invalid input without writing and logs only safe fields", async () => {
        const recipient = await createUser("RecipientInvalid");
        const actor = await createUser("ActorInvalid");
        const createSpy = vi.spyOn(Activity, "create");

        const result = await recordActivity({
            recipient: String(recipient._id),
            actor: String(actor._id),
            type: "mention",
            room: null,
            message: null,
            dedupeKey: "SECRET_DEDUPE_KEY",
            source: "mention_message",
            sourceId: "source-1",
            });
        expect(result.status).toBe("failed");
        expect(createSpy).not.toHaveBeenCalled();

        const failed = findCall("activity_write_failed");
        expect(failed?.[0]).toMatchObject({
            activityType: "mention",
            source: "mention_message",
            attempts: 1,
            maxAttempts: 2,
            retryOutcome: "non_retryable",
            outcome: "failed",
        });
        assertSafeFields(failed![0]);
        expect(JSON.stringify(failed?.[0])).not.toContain("SECRET_");
    });

    it("keeps successful writes when hydration or emit fails and logs separately", async () => {
        const { recipient, actor, room, input } = await baseInput();
        const message = await Message.create({
            sender: actor._id,
            room: room._id,
            content: "SECRET_MESSAGE_CONTENT",
        });
        const messageInput = {
            ...input,
            type: "mention" as const,
            message: String(message._id),
            dedupeKey: `mention:${message._id}`,
            source: "mention_message" as const,
            sourceId: String(message._id),
        };

        const messageFindSpy = vi
            .spyOn(Message, "find")
            .mockImplementationOnce(() => {
                throw new Error("SECRET_HYDRATION_FAILURE");
            });
        const hydratedFailure = await recordAndEmitActivity(
            {
                to: () => ({ emit: vi.fn() }),
            } as unknown as SocketIOServer,
            {
                ...messageInput,
                dedupeKey: `mention:${message._id}:hydration`,
            },
        );
        expect(hydratedFailure.status).toBe("created");
        messageFindSpy.mockRestore();
        const hydrationLog = findCall("activity_emit_failed");
        expect(hydrationLog?.[0]).toMatchObject({
            activityType: "mention",
            source: "mention_message",
            sourceId: String(message._id),
            outcome: "emit_failed",
            errorName: "Error",
        });
        expect(findCall("activity_write_failed")).toBeUndefined();
        expect(JSON.stringify(hydrationLog?.[0])).not.toContain("SECRET_");

        logMocks.error.mockClear();
        const io = {
            to: vi.fn(() => ({
                emit: () => {
                    throw new Error("SECRET_EMIT_FAILURE");
                },
            })),
        } as unknown as SocketIOServer;
        const freshMessage = await Message.create({
            sender: actor._id,
            room: room._id,
            content: "fresh",
        });
        const emitted = await recordActivity({
            ...messageInput,
            message: String(freshMessage._id),
            dedupeKey: `mention:${freshMessage._id}`,
            sourceId: String(freshMessage._id),
        });
        expect(emitted.status).toBe("created");
        if (emitted.status === "created") {
            addUserSocket(String(recipient._id), "socket-emit-fail");
            try {
                await emitActivityNew(io, emitted.activity);
            } finally {
                removeUserSocket(String(recipient._id), "socket-emit-fail");
            }
        }
        const emitLog = findCall("activity_emit_failed");
        expect(emitLog).toBeDefined();
        expect(emitLog?.[0]).toMatchObject({
            outcome: "emit_failed",
            errorName: "Error",
        });
        expect(findCall("activity_write_failed")).toBeUndefined();
        expect(JSON.stringify(emitLog?.[0])).not.toContain("SECRET_");
        expect(
            await Activity.countDocuments({
                recipient: recipient._id,
                dedupeKey: `mention:${freshMessage._id}`,
            }),
        ).toBe(1);
        expect(
            await Activity.countDocuments({
                recipient: recipient._id,
                dedupeKey: `mention:${message._id}:hydration`,
            }),
        ).toBe(1);
    });

    it("never logs sensitive payload content, names, emails, tokens or raw errors", async () => {
        const recipient = await User.create({
            name: "SECRET_RECIPIENT_NAME",
            email: "secret-recipient@test.com",
            publicId: generatePublicId(),
            password: "SECRET_PASSWORD_HASH",
            verified: true,
        });
        const actor = await User.create({
            name: "SECRET_ACTOR_NAME",
            email: "secret-actor@test.com",
            publicId: generatePublicId(),
            password: "SECRET_PASSWORD_HASH",
            verified: true,
        });
        const room = await Room.create({
            type: "group",
            name: "SECRET_ROOM_NAME",
            participants: [recipient._id, actor._id],
        });
        const error = nonRetryableError(
            "SECRET_MESSAGE_BODY password SECRET_PASSWORD_HASH jwt=SECRET_JWT",
        );
        error.stack = "SECRET_STACK_TRACE";
        vi.spyOn(Activity, "create").mockRejectedValue(error);

        const result = await recordActivity({
            recipient: String(recipient._id),
            actor: String(actor._id),
            type: "group_added",
            room: String(room._id),
            dedupeKey: `SECRET_DEDUPE_KEY_${room._id}`,
            source: "group_added",
            sourceId: String(room._id),
        });
        expect(result.status).toBe("failed");
        const serialized = JSON.stringify([
            ...logMocks.info.mock.calls,
            ...logMocks.warn.mock.calls,
            ...logMocks.error.mock.calls,
            ...logMocks.debug.mock.calls,
        ]);
        for (const forbidden of [
            "SECRET_RECIPIENT_NAME",
            "SECRET_ACTOR_NAME",
            "SECRET_ROOM_NAME",
            "secret-recipient@test.com",
            "secret-actor@test.com",
            "SECRET_PASSWORD_HASH",
            "SECRET_JWT",
            "SECRET_MESSAGE_BODY",
            "SECRET_STACK_TRACE",
            "SECRET_DEDUPE_KEY",
            "MongoServerError:",
        ]) {
            expect(serialized).not.toContain(forbidden);
        }
        expect(findCall("activity_write_failed")?.[0]).not.toHaveProperty(
            "stack",
        );
    });

    it("swallows unexpected Activity service rejections at the hook boundary", async () => {
        const recipient = await createUser("RecipientUnexpected");
        const actor = await createUser("ActorUnexpected");
        const room = await Room.create({
            type: "group",
            participants: [recipient._id, actor._id],
        });
        vi.spyOn(Activity, "create").mockRejectedValue(
            new Error("unexpected raw failure"),
        );
        const result = await recordAndEmitActivity(null, {
            recipient: String(recipient._id),
            actor: String(actor._id),
            type: "group_added",
            room: String(room._id),
            dedupeKey: `group_added:${room._id}:${recipient._id}`,
            source: "group_added",
            sourceId: String(room._id),
        });
        expect(result.status).toBe("failed");
    });
});
