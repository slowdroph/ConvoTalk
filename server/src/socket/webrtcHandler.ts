import { Server as SocketIOServer, Socket } from "socket.io";
import { randomUUID } from "crypto";
import Room from "../models/Room";
import {
    socketCallInitiateSchema,
    socketCallRespondSchema,
    socketCallEndSchema,
    socketWebRtcSignalSchema,
    safeParse,
} from "../validations/socket";
import { getUserSocketIds } from "./onlineUsers";
import { recordAndEmitActivity } from "../services/activity";

interface ActiveCall {
    callId: string;
    callerId: string;
    calleeId: string;
    roomId: string;
    callType: "audio" | "video";
    acceptedAt: Date | null;
    incomingOffered: boolean;
}

const calls = new Map<string, ActiveCall>();
const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
const DISCONNECT_GRACE_MS = 7_000;

function isParticipant(
    room: { participants: unknown[] } | null,
    userId: string,
): boolean {
    if (!room) return false;
    return room.participants.some((p) => String(p) === userId);
}

function isInCall(userId: string): boolean {
    for (const call of calls.values()) {
        if (call.callerId === userId || call.calleeId === userId) return true;
    }
    return false;
}

function removeCall(callId: string): void {
    calls.delete(callId);
}

function emitToUser(
    io: SocketIOServer,
    userId: string,
    event: string,
    data: unknown,
): void {
    const socketIds = getUserSocketIds(userId);
    if (!socketIds) return;
    for (const socketId of socketIds) {
        io.to(socketId).emit(event, data);
    }
}

const webrtcHandler = (io: SocketIOServer): void => {
    io.on("connection", (socket: Socket) => {
        const userId = socket.userId!;

        for (const [callId, call] of Array.from(calls.entries())) {
            if (call.callerId === userId || call.calleeId === userId) {
                const timer = disconnectTimers.get(callId);
                if (timer) {
                    clearTimeout(timer);
                    disconnectTimers.delete(callId);
                }
            }
        }

        socket.on(
            "call:initiate",
            async (
                data: {
                    roomId: string;
                    calleeId: string;
                    callType: "audio" | "video";
                },
                ack?: (res: { error?: string; callId?: string }) => void,
            ) => {
                try {
                    const parsed = safeParse(socketCallInitiateSchema, data);
                    if (!parsed.success) {
                        if (typeof ack === "function")
                            ack({ error: parsed.error });
                        return;
                    }
                    const { roomId, calleeId, callType } = parsed.data;

                    if (calleeId === userId) {
                        if (typeof ack === "function")
                            ack({ error: "Invalid call." });
                        return;
                    }
                    if (isInCall(userId)) {
                        if (typeof ack === "function")
                            ack({ error: "You are already in a call." });
                        return;
                    }
                    if (isInCall(calleeId)) {
                        if (typeof ack === "function")
                            ack({ error: "The user is already in another call." });
                        return;
                    }

                    const room = await Room.findById(roomId)
                        .select("type participants")
                        .lean();
                    if (!room || room.type !== "direct") {
                        if (typeof ack === "function")
                            ack({ error: "Room not found." });
                        return;
                    }
                    if (
                        !isParticipant(room, userId) ||
                        !isParticipant(room, calleeId)
                    ) {
                        if (typeof ack === "function")
                            ack({ error: "Acesso negado." });
                        return;
                    }

                    const call: ActiveCall = {
                        callId: randomUUID(),
                        callerId: userId,
                        calleeId,
                        roomId,
                        callType,
                        acceptedAt: null,
                        incomingOffered: false,
                    };
                    calls.set(call.callId, call);

                    const calleeSocketIds = getUserSocketIds(calleeId);
                    if (calleeSocketIds) {
                        for (const socketId of calleeSocketIds) {
                            if (!io.sockets.sockets.has(socketId)) continue;
                            io.to(socketId).emit("call:incoming", {
                                callId: call.callId,
                                roomId,
                                callerId: userId,
                                callType,
                            });
                            call.incomingOffered = true;
                        }
                    }

                    if (typeof ack === "function") ack({ callId: call.callId });
                } catch {
                    if (typeof ack === "function")
                        ack({ error: "Failed to start call." });
                }
            },
        );

        socket.on(
            "call:accept",
            async (
                data: { callId: string; calleeId: string },
                ack?: (res: { error?: string }) => void,
            ) => {
                try {
                    const parsed = safeParse(socketCallRespondSchema, data);
                    if (!parsed.success) {
                        if (typeof ack === "function")
                            ack({ error: parsed.error });
                        return;
                    }
                    const { callId, calleeId } = parsed.data;
                    const call = calls.get(callId);
                    if (
                        !call ||
                        call.calleeId !== calleeId ||
                        calleeId !== userId
                    ) {
                        if (typeof ack === "function")
                            ack({ error: "Call not found." });
                        return;
                    }
                    call.acceptedAt = new Date();
                    emitToUser(io, call.callerId, "call:accepted", {
                        callId,
                        calleeId,
                        callType: call.callType,
                        roomId: call.roomId,
                    });
                    if (typeof ack === "function") ack({});
                } catch {
                    if (typeof ack === "function")
                        ack({ error: "Failed to accept call." });
                }
            },
        );

        socket.on(
            "call:reject",
            async (
                data: { callId: string; calleeId: string },
                ack?: (res: { error?: string }) => void,
            ) => {
                try {
                    const parsed = safeParse(socketCallRespondSchema, data);
                    if (!parsed.success) return;
                    const { callId, calleeId } = parsed.data;
                    const call = calls.get(callId);
                    if (!call) return;
                    if (call.calleeId !== calleeId || calleeId !== userId)
                        return;
                    removeCall(callId);
                    const rejectTimer = disconnectTimers.get(callId);
                    if (rejectTimer) {
                        clearTimeout(rejectTimer);
                        disconnectTimers.delete(callId);
                    }
                    emitToUser(io, call.callerId, "call:rejected", {
                        callId,
                        roomId: call.roomId,
                    });
                    if (typeof ack === "function") ack({});
                } catch {
                    // silencioso
                }
            },
        );

        socket.on(
            "call:end",
            async (
                data: { callId: string },
                ack?: (res: { error?: string }) => void,
            ) => {
                try {
                    const parsed = safeParse(socketCallEndSchema, data);
                    if (!parsed.success) return;
                    const { callId } = parsed.data;
                    const call = calls.get(callId);
                    if (!call) return;
                    if (call.callerId !== userId && call.calleeId !== userId)
                        return;
                    const shouldRecordMissedCall =
                        call.callerId === userId &&
                        call.acceptedAt === null &&
                        call.incomingOffered === true;
                    removeCall(callId);
                    const endTimer = disconnectTimers.get(callId);
                    if (endTimer) {
                        clearTimeout(endTimer);
                        disconnectTimers.delete(callId);
                    }
                    const endedData = { callId, roomId: call.roomId };
                    emitToUser(io, call.callerId, "call:ended", endedData);
                    emitToUser(io, call.calleeId, "call:ended", endedData);
                    if (shouldRecordMissedCall) {
                        try {
                            await recordAndEmitActivity(io, {
                                recipient: call.calleeId,
                                actor: call.callerId,
                                type: "missed_call",
                                room: call.roomId,
                                callType: call.callType,
                                dedupeKey: `missed_call:${callId}`,
                                source: "missed_call",
                                sourceId: callId,
                            });
                        } catch {
                            // Activity failures must not affect call ending.
                        }
                    }
                    if (typeof ack === "function") ack({});
                } catch {
                    // silencioso
                }
            },
        );

        const handleSignal = (
            event: "webrtc:offer" | "webrtc:answer" | "webrtc:ice-candidate",
        ) => {
            socket.on(
                event,
                async (data: {
                    callId: string;
                    targetId: string;
                    payload: unknown;
                }) => {
                    try {
                        const parsed = safeParse(
                            socketWebRtcSignalSchema,
                            data,
                        );
                        if (!parsed.success) return;
                        const { callId, targetId, payload } = parsed.data;
                        const call = calls.get(callId);
                        if (!call) return;

                        const isCaller = call.callerId === userId;
                        const isCallee = call.calleeId === userId;
                        if (!isCaller && !isCallee) return;

                        const expectedTarget = isCaller
                            ? call.calleeId
                            : call.callerId;
                        if (targetId !== expectedTarget) return;

                        emitToUser(io, targetId, event, {
                            callId,
                            roomId: call.roomId,
                            from: userId,
                            payload,
                        });
                    } catch {
                        // silencioso
                    }
                },
            );
        };

        handleSignal("webrtc:offer");
        handleSignal("webrtc:answer");
        handleSignal("webrtc:ice-candidate");

        socket.on("disconnect", () => {
            const remainingSockets = getUserSocketIds(userId);
            const hasOtherSockets =
                remainingSockets && remainingSockets.size > 0;

            for (const [callId, call] of Array.from(calls.entries())) {
                if (call.callerId === userId || call.calleeId === userId) {
                    if (hasOtherSockets) continue;
                    const timer = setTimeout(() => {
                        disconnectTimers.delete(callId);
                        const currentCall = calls.get(callId);
                        if (currentCall) {
                            removeCall(callId);
                            const otherUserId =
                                currentCall.callerId === userId
                                    ? currentCall.calleeId
                                    : currentCall.callerId;
                            emitToUser(
                                io,
                                otherUserId,
                                "call:ended",
                                { callId, roomId: currentCall.roomId },
                            );
                        }
                    }, DISCONNECT_GRACE_MS);
                    disconnectTimers.set(callId, timer);
                }
            }
        });
    });
};

export default webrtcHandler;
