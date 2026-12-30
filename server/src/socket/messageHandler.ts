import Message from "../models/Message";
import Room from "../models/Room";
import {
    socketMessageSchema,
    socketReplySchema,
    safeParse,
} from "../validations/socket";
import {
    getClientIp,
    isRateLimited,
    isIpEventRateLimited,
    isRoomRateLimited,
} from "./rateLimit";
import type { ConnectionContext, ParentMessageLean } from "./shared";
import {
    senderPayloadFrom,
    parentPayload,
    isDuplicateClientMessageId,
    isRoomParticipant,
    isRoomBlocked,
    triggerPushForRoom,
    triggerMentionNotifications,
    extractMentionsFromContent,
    emitConversationMessageHints,
} from "./shared";
import { logger } from "../config/logger";
import type { MessageAck, MessageQuotaPayload } from "../../../shared/types";
import {
    consumeMessageQuota,
    refundMessageQuota,
} from "../services/messageQuota";
import { emitToUser } from "../utils/socket";
import { recordMessageActivities } from "../services/activity";

function parentAuthorIdFrom(parent: ParentMessageLean): string | null {
    const sender = parent.sender;
    if (!sender) return null;
    if (typeof sender === "string") return sender;
    if (typeof (sender as { _id?: unknown })._id !== "undefined") {
        return String((sender as { _id: unknown })._id);
    }
    return String(sender);
}

async function reserveMessageQuota(
    ctx: ConnectionContext,
    ack?: (res: MessageAck) => void,
): Promise<MessageQuotaPayload | null | undefined> {
    if (ctx.verified) return null;

    const result = await consumeMessageQuota(ctx.userId);

    if (result.verified) {
        ctx.verified = true;
        return null;
    }

    if (!result.allowed) {
        if (typeof ack === "function") {
            ack({
                error:
                    "You have reached the daily message limit. Verify your email to send without limits.",
                code: "MESSAGE_QUOTA_EXCEEDED",
                quota: result.quota ?? undefined,
            });
        }
        return undefined;
    }

    return result.quota;
}

async function refundReservedQuota(
    ctx: ConnectionContext,
    quota: MessageQuotaPayload | null,
): Promise<void> {
    if (!quota) return;

    try {
        const updated = await refundMessageQuota(ctx.userId);
        if (updated) {
            await emitToUser(ctx.io, ctx.userId, "quota:update", updated);
        }
    } catch (error) {
        logger.error(
            { error, userId: ctx.userId },
            "failed to return message quota",
        );
    }
}

function publishQuotaUpdate(
    ctx: ConnectionContext,
    quota: MessageQuotaPayload | null,
): void {
    if (!quota) return;
    void emitToUser(ctx.io, ctx.userId, "quota:update", quota).catch((error) => {
        logger.error(
            { error, userId: ctx.userId },
            "failed to emit quota:update",
        );
    });
}

async function isDuplicateSubmission(
    userId: string,
    clientMessageId?: string,
): Promise<boolean> {
    if (!clientMessageId) return false;
    return Boolean(await Message.exists({ sender: userId, clientMessageId }));
}

export function registerMessageHandlers(ctx: ConnectionContext): void {
    const { io, socket, userId, getSenderInfo } = ctx;

    socket.on(
        "message",
        async (
            data: {
                roomId: string;
                content: string;
                clientMessageId?: string;
                attachments?: {
                    url: string;
                    filename: string;
                    mimetype: string;
                    size: number;
                    publicId: string;
                }[];
            },
            ack?: (res: MessageAck) => void,
        ) => {
            let reservedQuota: MessageQuotaPayload | null = null;
            try {
                if (isRateLimited(socket.id)) {
                    if (typeof ack === "function") {
                        ack({
                            error: "You are sending messages too quickly. Please wait a moment.",
                        });
                    }
                    return;
                }

                if (isIpEventRateLimited(getClientIp(socket), "message")) {
                    if (typeof ack === "function") {
                        ack({
                            error: "Muitas mensagens. Aguarde um pouco antes de continuar.",
                        });
                    }
                    return;
                }

                const parsed = safeParse(socketMessageSchema, data);
                if (!parsed.success) {
                    if (typeof ack === "function") {
                        ack({ error: parsed.error });
                    }
                    return;
                }
                const { roomId, content, attachments, clientMessageId } =
                    parsed.data;

                if (isRoomRateLimited(roomId, socket.id)) {
                    if (typeof ack === "function") {
                        ack({
                            error: "This conversation is receiving too many messages. Please wait a moment.",
                        });
                    }
                    return;
                }

                if (!(await isRoomParticipant(roomId, userId))) {
                    if (typeof ack === "function") {
                        ack({
                            error: "You are not a member of this conversation.",
                        });
                    }
                    return;
                }

                if (await isRoomBlocked(roomId, userId)) {
                    if (typeof ack === "function") {
                        ack({
                            error: "Cannot send a message to this user.",
                        });
                    }
                    return;
                }

                if (await isDuplicateSubmission(userId, clientMessageId)) {
                    if (typeof ack === "function") {
                        ack({});
                    }
                    return;
                }

                const info = await getSenderInfo();

                const mentions = await extractMentionsFromContent(content, roomId);

                const quota = await reserveMessageQuota(ctx, ack);
                if (quota === undefined) return;
                reservedQuota = quota;

                const message = await Message.create({
                    sender: userId,
                    room: roomId,
                    content,
                    attachments: attachments || [],
                    clientMessageId: clientMessageId || null,
                    mentions,
                });

                reservedQuota = null;
                publishQuotaUpdate(ctx, quota);

                Room.updateOne(
                    { _id: roomId },
                    {
                        $max: { [`lastReadAt.${userId}`]: new Date() },
                        $set: { lastMessageAt: new Date() },
                    },
                ).catch((err) => {
                    logger.error({ userId, roomId, error: err }, "failed to update lastReadAt/lastMessageAt");
                });

                const payload = {
                    _id: String(message._id),
                    sender: senderPayloadFrom(info, userId),
                    content: message.content ?? "",
                    type: "text" as const,
                    room: roomId,
                    deleted: false,
                    edited: false,
                    reactions: {} as Record<string, string[]>,
                    attachments: (message.attachments ?? []).map((a) => ({
                        url: a.url,
                        filename: a.filename,
                        mimetype: a.mimetype,
                        size: a.size,
                        publicId: a.publicId,
                    })),
                    readBy: [] as string[],
                    mentions: message.mentions?.map(String) ?? [],
                    parentMessage: null,
                    createdAt: message.createdAt.toISOString(),
                    ...(clientMessageId ? { clientMessageId } : {}),
                };

                io.to(roomId).emit("message", payload);
                await emitConversationMessageHints(
                    io,
                    roomId,
                    userId,
                    {
                        name: info?.name || "User",
                        avatar: info?.avatar || "",
                    },
                    message,
                ).catch((error) => {
                    logger.error(
                        { userId, roomId, error },
                        "failed to emit conversation message hints",
                    );
                });
                triggerPushForRoom(
                    roomId,
                    userId,
                    info?.name || "User",
                    message.content || "",
                    String(message._id),
                ).catch(() => {});
                triggerMentionNotifications(io, roomId, userId, {
                    name: info?.name || "User",
                    avatar: info?.avatar || "",
                }, {
                    _id: message._id,
                    content: message.content,
                    createdAt: message.createdAt,
                }).catch(() => {});
                try {
                    await recordMessageActivities({
                        io,
                        actorId: userId,
                        roomId,
                        messageId: String(message._id),
                        mentions: (message.mentions ?? []).map(String),
                    });
                } catch {
                    // Activity failures must not affect message delivery.
                }
                if (typeof ack === "function") {
                    ack({});
                }

            } catch (error) {
                await refundReservedQuota(ctx, reservedQuota);
                if (isDuplicateClientMessageId(error)) {
                    if (typeof ack === "function") {
                        ack({});
                    }
                    return;
                }
                logger.error({ userId, error }, "failed to save message");
                if (typeof ack === "function") {
                    ack({ error: "Failed to send message." });
                }
            }
        },
    );

    socket.on(
        "reply",
        async (
            data: {
                roomId: string;
                parentId: string;
                content: string;
                attachments?: {
                    url: string;
                    filename: string;
                    mimetype: string;
                    size: number;
                    publicId: string;
                }[];
            },
            ack?: (res: MessageAck) => void,
        ) => {
            let reservedQuota: MessageQuotaPayload | null = null;
            try {
                if (isRateLimited(socket.id)) {
                    if (typeof ack === "function") {
                        ack({
                            error: "You are sending messages too quickly. Please wait a moment.",
                        });
                    }
                    return;
                }

                if (isIpEventRateLimited(getClientIp(socket), "reply")) {
                    if (typeof ack === "function") {
                        ack({
                            error: "Muitas mensagens. Aguarde um pouco antes de continuar.",
                        });
                    }
                    return;
                }

                const parsed = safeParse(socketReplySchema, data);
                if (!parsed.success) {
                    if (typeof ack === "function") {
                        ack({ error: parsed.error });
                    }
                    return;
                }
                const {
                    roomId,
                    parentId,
                    content,
                    attachments,
                    clientMessageId,
                } = parsed.data;

                if (isRoomRateLimited(roomId, socket.id)) {
                    if (typeof ack === "function") {
                        ack({
                            error: "This conversation is receiving too many messages. Please wait a moment.",
                        });
                    }
                    return;
                }

                if (!(await isRoomParticipant(roomId, userId))) {
                    if (typeof ack === "function") {
                        ack({
                            error: "You are not a member of this conversation.",
                        });
                    }
                    return;
                }

                if (await isRoomBlocked(roomId, userId)) {
                    if (typeof ack === "function") {
                        ack({
                            error: "Cannot send a message to this user.",
                        });
                    }
                    return;
                }

                if (await isDuplicateSubmission(userId, clientMessageId)) {
                    if (typeof ack === "function") {
                        ack({});
                    }
                    return;
                }

                const parent = await Message.findOne({
                    _id: parentId,
                    room: roomId,
                })
                    .select("sender content attachments deleted")
                    .populate("sender", "name publicId avatar status")
                    .lean<ParentMessageLean>();
                if (!parent) {
                    if (typeof ack === "function") {
                        ack({ error: "Original message not found." });
                    }
                    return;
                }

                const info = await getSenderInfo();

                const mentions = await extractMentionsFromContent(content, roomId);

                const quota = await reserveMessageQuota(ctx, ack);
                if (quota === undefined) return;
                reservedQuota = quota;

                const message = await Message.create({
                    sender: userId,
                    room: roomId,
                    content,
                    attachments: attachments || [],
                    parentMessage: parentId,
                    clientMessageId: clientMessageId || null,
                    mentions,
                });

                reservedQuota = null;
                publishQuotaUpdate(ctx, quota);

                Room.updateOne(
                    { _id: roomId },
                    {
                        $max: { [`lastReadAt.${userId}`]: new Date() },
                        $set: { lastMessageAt: new Date() },
                    },
                ).catch((err) => {
                    logger.error({ userId, roomId, error: err }, "failed to update lastReadAt/lastMessageAt");
                });

                const payload = {
                    _id: String(message._id),
                    sender: senderPayloadFrom(info, userId),
                    content: message.content ?? "",
                    type: "text" as const,
                    room: roomId,
                    deleted: false,
                    edited: false,
                    reactions: {} as Record<string, string[]>,
                    attachments: (message.attachments ?? []).map((a) => ({
                        url: a.url,
                        filename: a.filename,
                        mimetype: a.mimetype,
                        size: a.size,
                        publicId: a.publicId,
                    })),
                    readBy: [] as string[],
                    mentions: message.mentions?.map(String) ?? [],
                    parentMessage: parentPayload(parent),
                    createdAt: message.createdAt.toISOString(),
                    ...(clientMessageId ? { clientMessageId } : {}),
                };

                io.to(roomId).emit("message", payload);
                io.to(roomId).emit("thread_reply", {
                    parentId,
                    message: payload,
                });
                await emitConversationMessageHints(
                    io,
                    roomId,
                    userId,
                    {
                        name: info?.name || "User",
                        avatar: info?.avatar || "",
                    },
                    message,
                ).catch((error) => {
                    logger.error(
                        { userId, roomId, error },
                        "failed to emit conversation message hints",
                    );
                });
                triggerPushForRoom(
                    roomId,
                    userId,
                    info?.name || "User",
                    message.content || "",
                    String(message._id),
                ).catch(() => {});
                triggerMentionNotifications(io, roomId, userId, {
                    name: info?.name || "User",
                    avatar: info?.avatar || "",
                }, {
                    _id: message._id,
                    content: message.content,
                    createdAt: message.createdAt,
                }).catch(() => {});
                try {
                    await recordMessageActivities({
                        io,
                        actorId: userId,
                        roomId,
                        messageId: String(message._id),
                        mentions: (message.mentions ?? []).map(String),
                        parentAuthorId: parentAuthorIdFrom(parent),
                    });
                } catch {
                    // Activity failures must not affect reply delivery.
                }
                if (typeof ack === "function") {
                    ack({});
                }

            } catch (error) {
                await refundReservedQuota(ctx, reservedQuota);
                if (isDuplicateClientMessageId(error)) {
                    if (typeof ack === "function") {
                        ack({});
                    }
                    return;
                }
                logger.error({ userId, error }, "failed to save reply");
                if (typeof ack === "function") {
                    ack({ error: "Failed to send reply." });
                }
            }
        },
    );
}
