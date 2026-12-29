import Message from "../models/Message";
import ReadLog from "../models/ReadLog";
import { socketReadManySchema, safeParse } from "../validations/socket";
import type { ConnectionContext } from "./shared";
import { isRoomParticipant } from "./shared";
import { logger } from "../config/logger";
import { performReadTransition } from "../services/conversationPreference";

export function registerReadHandlers(ctx: ConnectionContext): void {
    const { io, socket, userId } = ctx;

    socket.on(
        "read_messages",
        async (data: { roomId: string; messageIds: string[] }) => {
            try {
                const parsed = safeParse(socketReadManySchema, data);
                if (!parsed.success) return;
                const { roomId, messageIds } = parsed.data;

                if (!(await isRoomParticipant(roomId, userId))) return;

                const roomMessages = await Message.find({
                    _id: { $in: messageIds },
                    room: roomId,
                })
                    .select("_id")
                    .lean<{ _id: unknown }[]>();
                if (roomMessages.length === 0) return;

                const validIds = new Set(
                    roomMessages.map((message) => String(message._id)),
                );
                const validMessageIds = messageIds.filter((id) =>
                    validIds.has(String(id)),
                );

                await Message.updateMany(
                    { _id: { $in: validMessageIds }, room: roomId },
                    { $addToSet: { readBy: userId } },
                );

                if (socket.sessionId) {
                    const readLogEntries = validMessageIds.map((messageId) => ({
                        userId,
                        sessionId: socket.sessionId,
                        messageId,
                        roomId,
                        readAt: new Date(),
                    }));
                    await ReadLog.insertMany(readLogEntries, { ordered: false }).catch((err) => {
                        if (err?.code !== 11000) {
                            logger.error({ userId, error: err }, "failed to save read logs");
                        }
                    });
                }

                await performReadTransition(userId, roomId, io);

                io.to(roomId).emit("messages_read", {
                    messageIds: validMessageIds,
                    userId,
                });
            } catch (error) {
                logger.error(
                    { userId, error },
                    "failed to mark messages as read",
                );
            }
        },
    );
}
