import { useEffect, useRef, useCallback } from "react";
import { Socket } from "socket.io-client";
import type {
    ConversationMessageEvent,
    MentionNotificationPayload,
} from "../types";
import { parseConversationMessageEvent } from "../features/chat/conversation/normalize";
import { createBoundedMessageDedupe } from "../features/chat/conversation/refs";
import i18n from "../i18n";
import { setNotificationBadge } from "../lib/pageTitle";
import { playNotificationSound } from "../utils/sound";
import { useToast } from "../contexts/ToastContext";
import {
    getBrowserNotificationsEnabled,
    getSoundEnabled,
    getTitleBadgeEnabled,
} from "../utils/notificationPrefs";

const NOTIFICATION_DEDUPE_SCOPE = "__notifications__";

function truncatePreview(value: string): string {
    return value.length > 100 ? `${value.slice(0, 100)}...` : value;
}

function parseMentionPayload(
    input: unknown,
): MentionNotificationPayload | null {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
        return null;
    }
    const payload = input as Record<string, unknown>;
    if (
        typeof payload.messageId !== "string" ||
        payload.messageId.trim() === "" ||
        typeof payload.roomId !== "string" ||
        payload.roomId.trim() === "" ||
        typeof payload.content !== "string"
    ) {
        return null;
    }
    if (
        typeof payload.sender !== "object" ||
        payload.sender === null ||
        Array.isArray(payload.sender)
    ) {
        return null;
    }
    const sender = payload.sender as Record<string, unknown>;
    if (
        typeof sender._id !== "string" ||
        sender._id.trim() === "" ||
        typeof sender.name !== "string"
    ) {
        return null;
    }
    return {
        messageId: payload.messageId,
        roomId: payload.roomId,
        sender: payload.sender as MentionNotificationPayload["sender"],
        content: payload.content,
        createdAt:
            typeof payload.createdAt === "string" ? payload.createdAt : "",
    };
}

export function useNotifications(
    socket: Socket | null,
    user: { _id: string; name: string } | null,
    activeRoomId: string | null,
    isRoomMuted?: (roomId: string) => boolean,
) {
    const unreadCount = useRef(0);
    const activeRoomIdRef = useRef(activeRoomId);
    const isRoomMutedRef = useRef(isRoomMuted);
    const dedupeRef = useRef<{
        conversation: ReturnType<typeof createBoundedMessageDedupe>;
        mention: ReturnType<typeof createBoundedMessageDedupe>;
        surface: ReturnType<typeof createBoundedMessageDedupe>;
    } | null>(null);
    if (dedupeRef.current === null) {
        dedupeRef.current = {
            conversation: createBoundedMessageDedupe(),
            mention: createBoundedMessageDedupe(),
            surface: createBoundedMessageDedupe(),
        };
    }
    const { showToast } = useToast();
    const userId = user?._id ?? null;

    useEffect(() => {
        activeRoomIdRef.current = activeRoomId;
    }, [activeRoomId]);

    useEffect(() => {
        isRoomMutedRef.current = isRoomMuted;
    }, [isRoomMuted]);

    const updateTitle = useCallback(() => {
        setNotificationBadge(unreadCount.current, getTitleBadgeEnabled());
    }, []);

    useEffect(() => {
        if (!socket || !userId) return;

        let active = true;
        const dedupe = dedupeRef.current!;
        const isMuted = (roomId: string) =>
            Boolean(isRoomMutedRef.current?.(roomId));

        const showBrowserFallback = async (
            title: string,
            body: string,
            roomId: string,
            tag: string,
        ) => {
            if (
                !document.hidden ||
                !getBrowserNotificationsEnabled() ||
                !("Notification" in window) ||
                Notification.permission !== "granted" ||
                isMuted(roomId)
            ) {
                return;
            }
            const wasActiveAtStart = roomId === activeRoomIdRef.current;
            let hasPushSubscription = false;
            if ("serviceWorker" in navigator) {
                try {
                    const registration =
                        await navigator.serviceWorker.ready;
                    hasPushSubscription = Boolean(
                        await registration.pushManager.getSubscription(),
                    );
                } catch {
                    hasPushSubscription = false;
                }
            }
            if (
                !active ||
                !document.hidden ||
                !getBrowserNotificationsEnabled() ||
                !("Notification" in window) ||
                Notification.permission !== "granted" ||
                isMuted(roomId) ||
                (roomId === activeRoomIdRef.current && !wasActiveAtStart)
            ) {
                return;
            }
            if (!hasPushSubscription) {
                new Notification(title, {
                    body,
                    icon: "/favicon.svg",
                    tag,
                });
            }
        };

        const handleConversationMessage = async (input: unknown) => {
            const event: ConversationMessageEvent | null =
                parseConversationMessageEvent(input);
            if (!event) return;
            if (event.sender._id === userId) return;
            if (
                dedupe.conversation.has(
                    NOTIFICATION_DEDUPE_SCOPE,
                    event.messageId,
                )
            ) {
                return;
            }
            dedupe.conversation.add(
                NOTIFICATION_DEDUPE_SCOPE,
                event.messageId,
            );

            if (event.mentionedUserIds.includes(userId)) return;
            if (isMuted(event.roomId)) return;

            const isHidden = document.hidden;
            const isActiveRoom = event.roomId === activeRoomIdRef.current;
            if (isActiveRoom && !isHidden) return;

            if (
                dedupe.surface.has(
                    NOTIFICATION_DEDUPE_SCOPE,
                    event.messageId,
                )
            ) {
                return;
            }
            dedupe.surface.add(
                NOTIFICATION_DEDUPE_SCOPE,
                event.messageId,
            );

            const body = truncatePreview(event.preview);
            if (!isHidden) {
                showToast({
                    title: event.sender.name,
                    message: body,
                });
            }

            if (getSoundEnabled()) {
                playNotificationSound();
            }

            await showBrowserFallback(
                event.sender.name,
                body,
                event.roomId,
                event.roomId,
            );
            if (!active) return;

            if (!isActiveRoom) {
                unreadCount.current += 1;
                updateTitle();
            }
        };

        const handleMention = async (input: unknown) => {
            const payload = parseMentionPayload(input);
            if (!payload) return;
            if (payload.sender._id === userId) return;
            if (
                dedupe.mention.has(
                    NOTIFICATION_DEDUPE_SCOPE,
                    payload.messageId,
                )
            ) {
                return;
            }
            dedupe.mention.add(
                NOTIFICATION_DEDUPE_SCOPE,
                payload.messageId,
            );
            if (isMuted(payload.roomId)) return;

            const isHidden = document.hidden;
            if (
                payload.roomId === activeRoomIdRef.current &&
                !isHidden
            ) {
                return;
            }

            if (
                dedupe.surface.has(
                    NOTIFICATION_DEDUPE_SCOPE,
                    payload.messageId,
                )
            ) {
                return;
            }
            dedupe.surface.add(
                NOTIFICATION_DEDUPE_SCOPE,
                payload.messageId,
            );

            const body = truncatePreview(payload.content);
            const mentionTitle = i18n.t("chat:notifications.mentionTitle", {
                name: payload.sender.name,
            });
            if (!isHidden) {
                showToast({
                    title: mentionTitle,
                    message: body,
                });
            }

            if (getSoundEnabled()) {
                playNotificationSound();
            }

            await showBrowserFallback(
                mentionTitle,
                body,
                payload.roomId,
                `mention-${payload.roomId}`,
            );
        };

        socket.on("conversation:message", handleConversationMessage);
        socket.on("mention:new", handleMention);

        const handleVisibility = () => {
            if (!document.hidden && unreadCount.current > 0) {
                unreadCount.current = 0;
                updateTitle();
            }
        };

        document.addEventListener("visibilitychange", handleVisibility);

        return () => {
            active = false;
            socket.off("conversation:message", handleConversationMessage);
            socket.off("mention:new", handleMention);
            document.removeEventListener("visibilitychange", handleVisibility);
            dedupe.conversation.clearAll();
            dedupe.mention.clearAll();
            dedupe.surface.clearAll();
            unreadCount.current = 0;
            updateTitle();
        };
    }, [socket, userId, updateTitle, showToast]);

    useEffect(() => {
        unreadCount.current = 0;
        updateTitle();
    }, [activeRoomId, updateTitle]);
}
