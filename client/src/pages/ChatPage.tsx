import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar/Sidebar";
import ChatWindow from "../components/Chat/ChatWindow";
import ConnectionBanner from "../components/Chat/ConnectionBanner";
import CallModal from "../components/Chat/CallModal";
import SuggestedUsers from "../components/Chat/SuggestedUsers";
import GettingStarted from "../features/onboarding/components/GettingStarted";
import { deleteConversation } from "../services/rooms";
import { getErrorMessage } from "../utils/errors";
import { useConversationReadOnOpen } from "../features/chat/conversation/useConversationReadOnOpen";
import { selectFirstActiveRoom } from "../features/chat/conversation/selectors";
import { useSocket } from "../hooks/useSocket";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../contexts/ToastContext";
import { useRooms } from "../hooks/useRooms";
import { useNotifications } from "../hooks/useNotifications";
import { usePageTitle } from "../hooks/usePageTitle";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
    IncomingCallProvider,
    useIncomingCall,
} from "../contexts/IncomingCallContext";
import { WebRTCStateContext } from "../contexts/WebRTCStateContext";
import type { WebRTCState } from "../contexts/WebRTCStateContext";
import {
    getPendingMessages,
    removePendingMessage,
} from "../lib/offlineStorage";
import type { Room } from "../types";
import type { MessageAck } from "@shared/types";

export default function ChatPage() {
    const { socket } = useSocket();
    return (
        <IncomingCallProvider socket={socket}>
            <ChatPageInner />
        </IncomingCallProvider>
    );
}

function ChatPageInner() {
    const { t } = useTranslation("chat");
    const { t: tCommon } = useTranslation("common");
    const { roomId } = useParams();
    const navigate = useNavigate();
    const {
        rooms,
        roomsLoading,
        roomsError,
        activeRoom,
        setActiveRoom,
        unreadCounts,
        mentionUnreadCounts,
        loadRooms,
        removeRoom,
        updateRoom,
        requestRoomRead,
        sections,
    } = useRooms();
    const routeRoom = roomId
        ? rooms.find((room) => room._id === roomId)
        : undefined;
    const resolvedRoom = roomId
        ? routeRoom
        : (selectFirstActiveRoom(rooms) ?? undefined);
    const resolvedRoomId = resolvedRoom?._id ?? null;
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const isDesktop = useMediaQuery("(min-width: 1024px)");
    const [highlightMessageId, setHighlightMessageId] = useState<string | null>(
        null,
    );
    const [webrtcState, setWebrtcState] = useState<WebRTCState | null>(null);
    const { socket, connected } = useSocket();
    const { user } = useAuth();
    const { showToast } = useToast();
    const { incomingCall, setIncomingCall, setPendingAcceptedCall } =
        useIncomingCall();

    useNotifications(socket, user, resolvedRoomId);

    useEffect(() => {
        if (!connected || !navigator.onLine || !socket) return;
        let cancelled = false;

        getPendingMessages()
            .then((pending) => {
                for (const msg of pending) {
                    if (cancelled || !socket.connected) break;
                    socket.emit(
                        "message",
                        {
                            roomId: msg.roomId,
                            content: msg.content,
                            attachments: [],
                            clientMessageId: msg.id,
                        },
                        (res: MessageAck) => {
                            if (cancelled) return;
                            if (!res?.error) {
                                removePendingMessage(msg.id).catch(() => {});
                                return;
                            }
                            if (res.code === "MESSAGE_QUOTA_EXCEEDED") {
                                removePendingMessage(msg.id).catch(() => {});
                                showToast({
                                    type: "error",
                                    message: t("input.quotaLimitReached"),
                                });
                            }
                        },
                    );
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [connected, socket, showToast, t]);

    const recoveredRoomRef = useRef<string | null>(null);
    const mountedRef = useRef(true);
    const previousRoomIdsRef = useRef<Set<string>>(new Set());
    const previousActiveRoomRef = useRef<string | null>(null);
    const suppressedRouteRoomRef = useRef<string | null>(null);
    const deletingRoomIdsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (roomsLoading) {
            previousRoomIdsRef.current = new Set(
                rooms.map((room) => room._id),
            );
            previousActiveRoomRef.current = activeRoom;
            suppressedRouteRoomRef.current = null;
            return;
        }

        if (suppressedRouteRoomRef.current !== roomId) {
            suppressedRouteRoomRef.current = null;
        }

        const currentIds = new Set(rooms.map((room) => room._id));
        const previousIds = previousRoomIdsRef.current;
        const previousActive = previousActiveRoomRef.current;
        previousRoomIdsRef.current = currentIds;
        previousActiveRoomRef.current = activeRoom;

        const removedIds = new Set<string>();
        for (const id of previousIds) {
            if (!currentIds.has(id)) removedIds.add(id);
        }
        const routeRemoved = roomId ? removedIds.has(roomId) : false;
        const activeRemoved = previousActive
            ? removedIds.has(previousActive)
            : false;

        if (routeRemoved || activeRemoved) {
            suppressedRouteRoomRef.current = routeRemoved ? roomId ?? null : null;
            recoveredRoomRef.current = null;
            const fallback = selectFirstActiveRoom(rooms);
            setActiveRoom(fallback?._id ?? null);
            navigate(fallback ? `/chat/${fallback._id}` : "/chat", {
                replace: true,
            });
            return;
        }

        if (roomId) {
            const match = rooms.find((room) => room._id === roomId);
            if (match) {
                recoveredRoomRef.current = null;
                if (activeRoom !== match._id) setActiveRoom(match._id);
                return;
            }
            if (activeRoom !== null) setActiveRoom(null);
            if (suppressedRouteRoomRef.current === roomId) return;
            if (roomsError) return;
            if (recoveredRoomRef.current === roomId) return;
            recoveredRoomRef.current = roomId;
            void loadRooms().then((data) => {
                if (!mountedRef.current || !data) return;
                if (recoveredRoomRef.current !== roomId) return;
                if (data.some((room) => room._id === roomId)) return;
                const fallback = selectFirstActiveRoom(data);
                setActiveRoom(fallback?._id ?? null);
                navigate(fallback ? `/chat/${fallback._id}` : "/chat", {
                    replace: true,
                });
            });
            return;
        }

        const fallback = selectFirstActiveRoom(rooms);
        const fallbackId = fallback?._id ?? null;
        if (activeRoom !== fallbackId) setActiveRoom(fallbackId);
    }, [
        roomId,
        rooms,
        roomsLoading,
        roomsError,
        activeRoom,
        setActiveRoom,
        loadRooms,
        navigate,
    ]);

    useEffect(() => {
        return () => setActiveRoom(null);
    }, [setActiveRoom]);

    useEffect(() => {
        if (isDesktop && sidebarOpen) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSidebarOpen(false);
        }
    }, [isDesktop, sidebarOpen]);

    const handleSelectRoom = (roomId: string, messageId?: string) => {
        setActiveRoom(roomId);
        navigate(`/chat/${roomId}`, { replace: true });
        setHighlightMessageId(messageId ?? null);
        setSidebarOpen(false);
    };

    const handleConversationCreated = (roomId: string) => {
        loadRooms().then(() => {
            setActiveRoom(roomId);
            navigate(`/chat/${roomId}`, { replace: true });
        });
    };

    const handleGroupCreated = (roomId: string) => {
        loadRooms().then(() => {
            setActiveRoom(roomId);
            navigate(`/chat/${roomId}`, { replace: true });
        });
    };

    const handleGroupUpdated = (room: Room) => {
        updateRoom(room);
    };

    const handleDeleteRoom = async (deletedId: string) => {
        if (deletingRoomIdsRef.current.has(deletedId)) return;
        deletingRoomIdsRef.current.add(deletedId);
        try {
            await deleteConversation(deletedId);
        } catch (error) {
            console.error("Failed to delete conversation:", error);
            showToast({
                type: "error",
                message: getErrorMessage(error, t("sidebar.deleteChatError")),
            });
            return;
        } finally {
            deletingRoomIdsRef.current.delete(deletedId);
        }
        removeRoom(deletedId);
    };

    const handleLeaveRoom = (leftRoomId: string) => {
        removeRoom(leftRoomId);
    };

    useKeyboardShortcuts(
        Array.from({ length: Math.min(9, rooms.length) }, (_, i) => ({
            key: String(i + 1),
            ctrl: true,
            handler: () => handleSelectRoom(rooms[i]._id),
        })),
    );

    useKeyboardShortcuts([
        {
            key: "Escape",
            handler: () => setSidebarOpen(false),
        },
    ]);

    const handleAcceptGlobal = useCallback(() => {
        if (!incomingCall) return;
        setPendingAcceptedCall(incomingCall);
        const targetRoomId = incomingCall.roomId;
        const isSameRoom = targetRoomId === activeRoom;

        if (!isSameRoom) {
            navigate(`/chat/${targetRoomId}`, { replace: true });
        }

        setIncomingCall(null);
    }, [
        incomingCall,
        activeRoom,
        navigate,
        setIncomingCall,
        setPendingAcceptedCall,
    ]);

    const handleRejectGlobal = useCallback(() => {
        if (!incomingCall || !socket) return;
        socket.emit("call:reject", {
            callId: incomingCall.callId,
            calleeId: user?._id,
        });
        setIncomingCall(null);
    }, [incomingCall, socket, user, setIncomingCall]);

    const handleEndGlobal = useCallback(() => {
        if (webrtcState) {
            webrtcState.endCall();
        }
        setIncomingCall(null);
    }, [webrtcState, setIncomingCall]);

    const activationRoomId = resolvedRoomId;
    const handleReadError = useCallback(() => {
        showToast({
            type: "error",
            message: t("readSync.error"),
        });
    }, [showToast, t]);

    useConversationReadOnOpen({
        roomId: activationRoomId,
        requestRoomRead,
        onError: handleReadError,
    });

    usePageTitle(resolvedRoom?.name ?? tCommon("nav.chat"));

    const callerParticipant =
        incomingCall && resolvedRoom
            ? rooms
                  .find((r) => r._id === incomingCall.roomId)
                  ?.participants.find((p) => p._id === incomingCall.callerId)
            : null;

    const callerName = callerParticipant?.name ?? t("page.userFallback");
    const callerAvatar = callerParticipant?.avatar;

    const otherUser =
        resolvedRoom?.type === "direct"
            ? resolvedRoom.participants.find((p) => p._id !== user?._id)
            : null;

    return (
        <div className="flex h-full min-h-0 flex-col bg-background">
            <ConnectionBanner />
            <div className="flex flex-1 min-h-0 min-w-0">
                <Sidebar
                    rooms={rooms}
                    activeRoom={resolvedRoomId}
                    onSelectRoom={handleSelectRoom}
                    onConversationCreated={handleConversationCreated}
                    onGroupCreated={handleGroupCreated}
                    onDeleteRoom={handleDeleteRoom}
                    unreadCounts={unreadCounts}
                    mentionUnreadCounts={mentionUnreadCounts}
                    isOpen={sidebarOpen}
                    onClose={() => setSidebarOpen(false)}
                />
                {roomsLoading && rooms.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center">
                        <div className="w-8 h-8 border-2 border-primary-border border-t-transparent rounded-full animate-spin " />
                    </div>
                ) : roomsError && rooms.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center gap-4">
                        <p className="text-error text-sm ">
                            {roomsError}
                        </p>
                        <button
                            onClick={loadRooms}
                            className="px-4 py-2 bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-on-surface text-sm rounded-lg transition-colors    "
                        >
                            {t("common:actions.retry")}
                        </button>
                    </div>
                ) : resolvedRoom ? (
                    <WebRTCStateContext.Provider value={webrtcState}>
                        <ChatWindow
                            key={resolvedRoomId}
                            roomId={resolvedRoom._id}
                            roomName={resolvedRoom.name}
                            roomDescription={resolvedRoom.description}
                            roomType={resolvedRoom.type}
                            participants={resolvedRoom.participants}
                            admins={resolvedRoom.admins ?? []}
                            avatar={resolvedRoom.avatar ?? ""}
                            createdBy={resolvedRoom.createdBy ?? null}
                            visibility={resolvedRoom.visibility}
                            onRoomUpdated={handleGroupUpdated}
                            onRoomDeleted={handleDeleteRoom}
                            onRoomLeft={handleLeaveRoom}
                            onOpenSidebar={() => setSidebarOpen(true)}
                            highlightMessageId={highlightMessageId}
                            initialPinnedMessageIds={(
                                resolvedRoom.pinnedMessages ?? []
                            ).map((p) => String(p.message))}
                            onWebRTCState={setWebrtcState}
                        />
                    </WebRTCStateContext.Provider>
                ) : sections.pinned.length === 0 &&
                  sections.recent.length === 0 ? (
                    <div className="flex-1 flex flex-col gap-5 p-6 pt-8 overflow-y-auto min-h-0">
                        <div className="text-center">
                            <h3 className="text-on-surface font-semibold ">
                                {t("page.noRoomsTitle")}
                            </h3>
                            <p className="text-on-surface-variant text-sm max-w-sm mx-auto mt-1 ">
                                {t("page.noRoomsDescription")}
                            </p>
                        </div>
                        <GettingStarted
                            roomId={roomId}
                            rooms={rooms}
                            roomsLoading={roomsLoading}
                            roomsError={roomsError}
                            activeRoomData={resolvedRoom}
                            user={user}
                        />
                        <SuggestedUsers
                            onConversationCreated={handleConversationCreated}
                        />
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="min-h-11 self-center inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-high px-4 py-2 text-sm text-on-surface transition-colors hover:bg-surface-container-highest     lg:hidden"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M4 6h16M4 12h16M4 18h16"
                                />
                            </svg>
                            {t("page.openConversations")}
                        </button>
                    </div>
                ) : (
                    <div className="flex-1 flex items-center justify-center text-on-surface-variant ">
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="min-h-11 inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-high px-4 py-2 text-sm text-on-surface transition-colors hover:bg-surface-container-highest     lg:hidden"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M4 6h16M4 12h16M4 18h16"
                                />
                            </svg>
                            {t("page.openConversations")}
                        </button>
                    </div>
                )}
            </div>

            {incomingCall && (
                <CallModal
                    phase="incoming"
                    callType={incomingCall.callType}
                    remoteName={callerName}
                    remoteAvatar={callerAvatar}
                    localName={user?.name}
                    localAvatar={user?.avatar}
                    localStream={null}
                    remoteStream={null}
                    muted={false}
                    cameraOff={false}
                    isOtherOnline={true}
                    callStartTime={null}
                    onAccept={handleAcceptGlobal}
                    onReject={handleRejectGlobal}
                    onEnd={handleEndGlobal}
                    onToggleMute={() => {}}
                    onToggleCamera={() => {}}
                />
            )}

            {webrtcState && webrtcState.phase !== "idle" && !incomingCall && (
                <CallModal
                    phase={webrtcState.phase}
                    callType={webrtcState.callType}
                    remoteName={otherUser?.name ?? t("page.userFallback")}
                    remoteAvatar={otherUser?.avatar}
                    localName={user?.name}
                    localAvatar={user?.avatar}
                    localStream={webrtcState.localStream}
                    remoteStream={webrtcState.remoteStream}
                    muted={webrtcState.muted}
                    cameraOff={webrtcState.cameraOff}
                    isOtherOnline={true}
                    callStartTime={webrtcState.callStartTime}
                    onAccept={() => {}}
                    onReject={() => {}}
                    onEnd={webrtcState.endCall}
                    onToggleMute={webrtcState.toggleMute}
                    onToggleCamera={webrtcState.toggleCamera}
                />
            )}
        </div>
    );
}
