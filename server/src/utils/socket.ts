import { Server as SocketIOServer } from "socket.io";
import type {
    ConversationRemovedReason,
    ConversationStatePayload,
} from "../../../shared/types";
import { logger } from "../config/logger";
import { getUserSocketIds } from "../socket/onlineUsers";

export async function emitToUser(
    io: SocketIOServer,
    targetUserId: string,
    event: string,
    payload: unknown,
): Promise<void> {
    const socketIds = getUserSocketIds(targetUserId);
    if (!socketIds?.size) return;

    for (const socketId of socketIds) {
        io.to(socketId).emit(event, payload);
    }
}

export async function emitConversationState(
    io: SocketIOServer | null | undefined,
    userId: string,
    state: ConversationStatePayload,
): Promise<void> {
    if (!io) return;
    await emitToUser(io, userId, "conversation:updated", state);
}

export async function leaveRoomForUser(
    io: SocketIOServer | null | undefined,
    userId: string,
    roomId: string,
): Promise<void> {
    if (!io) return;
    const socketIds = getUserSocketIds(userId);
    if (!socketIds?.size) return;

    for (const socketId of socketIds) {
        const socket = io.sockets.sockets.get(socketId);
        await socket?.leave(roomId);
    }
}

export async function removeUserFromRoomRealtime(
    io: SocketIOServer | null | undefined,
    userId: string,
    roomId: string,
    reason: ConversationRemovedReason,
): Promise<void> {
    await leaveRoomForUser(io, userId, roomId);
    if (!io) return;
    await emitToUser(io, userId, "conversation:removed", {
        roomId,
        reason,
    });
}

export async function emitForceLogout(
    io: SocketIOServer,
    targetUserId: string,
    reason: "remote_logout" | "all_devices" | "password_changed" | "session_expired" | "email_changed",
    targetSessionId?: string,
): Promise<void> {
    const { getUserSocketIds } = await import("../socket/onlineUsers");
    const socketIds = getUserSocketIds(targetUserId);
    if (!socketIds?.size) return;

    for (const socketId of socketIds) {
        const socket = io.sockets.sockets.get(socketId);
        if (!socket) continue;
        if (targetSessionId && (socket as { sessionId?: string }).sessionId !== targetSessionId) continue;
        socket.emit("session:force_logout", { reason });
        socket.disconnect(true);
    }
    logger.info({ targetUserId, reason, targetSessionId }, "force logout emitted and socket disconnected");
}
