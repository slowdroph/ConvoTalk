import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import { useRooms } from "../../hooks/useRooms";
import { useToast } from "../../contexts/ToastContext";
import type { Room } from "../../types";
import ConfirmDialog from "../ui/ConfirmDialog";
import { focusRingClasses } from "../ui/buttonStyles";
import { getLocalizedErrorMessage } from "../../utils/errors";
import {
    deleteConversation,
    leaveConversation,
} from "../../services/rooms";
import {
    selectArchivedUnreadHint,
    selectConversationSections,
} from "../../features/chat/conversation/selectors";
import ConversationRow from "../../features/chat/conversation/components/ConversationRow";
import ArchivedConversations from "../../features/chat/conversation/components/ArchivedConversations";

interface RoomListProps {
    rooms: Room[];
    activeRoom: string | null;
    onSelectRoom: (roomId: string) => void;
    onDeleteRoom?: (roomId: string) => void;
    unreadCounts: Record<string, number>;
    mentionUnreadCounts: Record<string, number>;
}

type FocusIntent =
    | { kind: "row"; roomId: string }
    | { kind: "trigger"; roomId: string }
    | { kind: "heading" }
    | { kind: "back" }
    | { kind: "archivedEntry" };

type ConfirmTarget = {
    type: "leave" | "delete";
    room: Room;
};

function pickNextRoomId(rooms: Room[], removedId: string): string | null {
    const index = rooms.findIndex((room) => room._id === removedId);
    if (index === -1) return rooms[0]?._id ?? null;
    return (rooms[index + 1] ?? rooms[index - 1])?._id ?? null;
}

export default function RoomList({
    rooms,
    activeRoom,
    onSelectRoom,
    unreadCounts,
    mentionUnreadCounts,
}: RoomListProps) {
    const { t } = useTranslation("chat");
    const { user } = useAuth();
    const { onlineUsers } = useSocket();
    const { showToast } = useToast();
    const { setRoomPreferences, markRoomUnread, removeRoom } = useRooms();

    const [showArchived, setShowArchived] = useState(false);
    const [confirmTarget, setConfirmTarget] =
        useState<ConfirmTarget | null>(null);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [focusRequest, setFocusRequest] = useState(0);

    const confirmBusyRef = useRef(false);
    const confirmFailedRef = useRef(false);
    const focusIntentRef = useRef<FocusIntent | null>(null);
    const listHeadingRef = useRef<HTMLHeadingElement>(null);
    const archivedEntryRef = useRef<HTMLButtonElement>(null);
    const backButtonRef = useRef<HTMLButtonElement>(null);
    const rowButtonsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
    const triggerButtonsRef = useRef<Map<string, HTMLButtonElement>>(
        new Map(),
    );

    const { pinned, recent, archived } = useMemo(
        () => selectConversationSections(rooms),
        [rooms],
    );
    const archivedUnreadHint = useMemo(
        () => selectArchivedUnreadHint(rooms),
        [rooms],
    );
    const sectionsRef = useRef({ pinned, recent, archived, showArchived });
    const userId = user?._id ?? null;
    const previousUserIdRef = useRef(userId);

    useEffect(() => {
        sectionsRef.current = { pinned, recent, archived, showArchived };
    }, [pinned, recent, archived, showArchived]);

    useEffect(() => {
        if (previousUserIdRef.current === userId) return;
        previousUserIdRef.current = userId;
        confirmBusyRef.current = false;
        confirmFailedRef.current = false;
        focusIntentRef.current = null;
        setShowArchived(false);
        setConfirmTarget(null);
        setConfirmBusy(false);
    }, [userId]);

    useEffect(() => {
        if (!showArchived || archived.length > 0) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setShowArchived(false);
    }, [showArchived, archived.length]);

    useEffect(() => {
        let cancelled = false;
        let frame: number | null = null;
        let timer: ReturnType<typeof setTimeout> | null = null;

        function scheduleRetry() {
            if (cancelled) return;
            if (typeof requestAnimationFrame === "function") {
                frame = requestAnimationFrame(attemptFocus);
            } else {
                timer = setTimeout(attemptFocus, 0);
            }
        }

        const resolveTarget = (intent: FocusIntent): HTMLElement | null => {
            if (intent.kind === "row") {
                return rowButtonsRef.current.get(intent.roomId) ?? null;
            }
            if (intent.kind === "trigger") {
                return (
                    triggerButtonsRef.current.get(intent.roomId) ??
                    rowButtonsRef.current.get(intent.roomId) ??
                    null
                );
            }
            if (intent.kind === "back") return backButtonRef.current;
            if (intent.kind === "archivedEntry") {
                return archivedEntryRef.current;
            }
            return listHeadingRef.current;
        };

        function attemptFocus() {
            if (cancelled) return;
            const intent = focusIntentRef.current;
            if (!intent) return;
            const target = resolveTarget(intent) ?? listHeadingRef.current;
            if (!target || target.closest("[inert]")) {
                scheduleRetry();
                return;
            }
            target.focus({ preventScroll: true });
            if (document.activeElement === target) {
                focusIntentRef.current = null;
            } else {
                scheduleRetry();
            }
        }

        attemptFocus();

        return () => {
            cancelled = true;
            if (
                frame !== null &&
                typeof cancelAnimationFrame === "function"
            ) {
                cancelAnimationFrame(frame);
            }
            if (timer !== null) clearTimeout(timer);
        };
    }, [focusRequest, rooms, showArchived]);

    useEffect(() => {
        if (!confirmTarget || confirmBusy || !confirmFailedRef.current) return;
        const dialogs = document.querySelectorAll<HTMLElement>(
            '[role="dialog"][aria-modal="true"]',
        );
        const dialog = dialogs[dialogs.length - 1];
        if (!dialog) return;
        if (dialog.contains(document.activeElement)) return;
        const buttons = dialog.querySelectorAll<HTMLElement>(
            "button:not([disabled])",
        );
        const target = buttons[buttons.length - 1] ?? dialog;
        target.focus({ preventScroll: true });
    }, [confirmTarget, confirmBusy]);

    const requestFocus = useCallback((intent: FocusIntent) => {
        focusIntentRef.current = intent;
        setFocusRequest((value) => value + 1);
    }, []);

    const registerOpenButton = useCallback(
        (roomId: string, node: HTMLButtonElement | null) => {
            if (node) rowButtonsRef.current.set(roomId, node);
            else rowButtonsRef.current.delete(roomId);
        },
        [],
    );

    const registerTriggerButton = useCallback(
        (roomId: string, node: HTMLButtonElement | null) => {
            if (node) triggerButtonsRef.current.set(roomId, node);
            else triggerButtonsRef.current.delete(roomId);
        },
        [],
    );

    const getOtherParticipant = (room: Room) =>
        room.participants.find((participant) => participant._id !== userId);

    const getDmDisplayName = (room: Room) =>
        getOtherParticipant(room)?.name || t("sidebar.userFallback");

    const getDmAvatarUrl = (room: Room) =>
        getOtherParticipant(room)?.avatar;

    const isDmOnline = (room: Room) => {
        const other = getOtherParticipant(room);
        return other
            ? onlineUsers.some((online) => online.userId === other._id)
            : false;
    };

    const getRoomDisplayName = (room: Room) =>
        room.type === "direct" ? getDmDisplayName(room) : room.name;

    const getRoomAvatar = (room: Room) =>
        room.type === "direct"
            ? { src: getDmAvatarUrl(room), name: getDmDisplayName(room) }
            : { src: room.avatar, name: room.name };

    const getLeaveBlockedReason = (room: Room): string | null => {
        if (room.type !== "group" || !userId) return null;
        if (room.createdBy !== userId) return null;
        const participants = room.participants ?? [];
        if (participants.length <= 1) return t("group.soleMemberHint");
        const otherAdmins = (room.admins ?? []).filter(
            (admin) => admin._id !== userId,
        );
        if (otherAdmins.length === 0) return t("group.creatorPromoteHint");
        return null;
    };

    const handleTogglePin = async (room: Room) => {
        const pinnedNow = room.preferences?.pinned === true;
        const result = await setRoomPreferences(room._id, {
            pinned: !pinnedNow,
        });
        if (result.ok) {
            showToast({
                type: "success",
                message: t(
                    pinnedNow
                        ? "sidebar.feedback.unpinSuccess"
                        : "sidebar.feedback.pinSuccess",
                ),
            });
            requestFocus({ kind: "trigger", roomId: room._id });
            return;
        }
        if (result.cancelled) return;
        showToast({
            type: "error",
            message: getLocalizedErrorMessage(
                result.error,
                t("sidebar.feedback.preferenceError"),
            ),
        });
        requestFocus({ kind: "trigger", roomId: room._id });
    };

    const handleToggleMute = async (room: Room) => {
        const mutedNow = room.preferences?.muted === true;
        const result = await setRoomPreferences(room._id, {
            muted: !mutedNow,
        });
        if (result.ok) {
            showToast({
                type: "success",
                message: t(
                    mutedNow
                        ? "sidebar.feedback.unmuteSuccess"
                        : "sidebar.feedback.muteSuccess",
                ),
            });
            requestFocus({ kind: "trigger", roomId: room._id });
            return;
        }
        if (result.cancelled) return;
        showToast({
            type: "error",
            message: getLocalizedErrorMessage(
                result.error,
                t("sidebar.feedback.preferenceError"),
            ),
        });
        requestFocus({ kind: "trigger", roomId: room._id });
    };

    const handleMarkUnread = async (room: Room) => {
        const result = await markRoomUnread(room._id);
        if (result.ok) {
            showToast({
                type: "success",
                message: t("sidebar.feedback.markUnreadSuccess"),
            });
            requestFocus({ kind: "trigger", roomId: room._id });
            return;
        }
        if (result.cancelled) return;
        showToast({
            type: "error",
            message: getLocalizedErrorMessage(
                result.error,
                t("sidebar.feedback.unreadError"),
            ),
        });
        requestFocus({ kind: "trigger", roomId: room._id });
    };

    const handleToggleArchive = async (room: Room) => {
        const archivedNow = room.preferences?.archived === true;
        const currentSections = sectionsRef.current;
        let focusOnSuccess: FocusIntent;
        if (!archivedNow) {
            const nextId = pickNextRoomId(
                [...currentSections.pinned, ...currentSections.recent],
                room._id,
            );
            focusOnSuccess = nextId
                ? { kind: "row", roomId: nextId }
                : { kind: "archivedEntry" };
        } else {
            const nextId = pickNextRoomId(
                currentSections.archived,
                room._id,
            );
            focusOnSuccess = nextId
                ? { kind: "row", roomId: nextId }
                : { kind: "heading" };
        }
        const result = await setRoomPreferences(room._id, {
            archived: !archivedNow,
        });
        if (result.ok) {
            showToast({
                type: "success",
                message: t(
                    archivedNow
                        ? "sidebar.feedback.unarchiveSuccess"
                        : "sidebar.feedback.archiveSuccess",
                ),
            });
            requestFocus(focusOnSuccess);
            return;
        }
        if (result.cancelled) return;
        showToast({
            type: "error",
            message: getLocalizedErrorMessage(
                result.error,
                t("sidebar.feedback.archiveError"),
            ),
        });
        requestFocus({ kind: "trigger", roomId: room._id });
    };

    const requestConfirmation = (
        type: "leave" | "delete",
        room: Room,
    ) => {
        confirmBusyRef.current = false;
        confirmFailedRef.current = false;
        setConfirmBusy(false);
        setConfirmTarget({ type, room });
    };

    const closeConfirm = () => {
        if (confirmBusyRef.current) return;
        confirmFailedRef.current = false;
        setConfirmTarget(null);
        setConfirmBusy(false);
    };

    const computeRemovalFocusIntent = (removedId: string): FocusIntent => {
        const current = sectionsRef.current;
        if (current.showArchived) {
            const nextId = pickNextRoomId(current.archived, removedId);
            return nextId
                ? { kind: "row", roomId: nextId }
                : { kind: "heading" };
        }
        const nextActiveId = pickNextRoomId(
            [...current.pinned, ...current.recent],
            removedId,
        );
        if (nextActiveId) return { kind: "row", roomId: nextActiveId };
        if (current.archived.length > 0) return { kind: "archivedEntry" };
        return { kind: "heading" };
    };

    const handleConfirmAction = async () => {
        const target = confirmTarget;
        if (!target || confirmBusyRef.current) return;
        confirmBusyRef.current = true;
        confirmFailedRef.current = false;
        setConfirmBusy(true);
        const focusIntentAfter = computeRemovalFocusIntent(target.room._id);
        try {
            if (target.type === "leave") {
                await leaveConversation(target.room._id);
            } else {
                await deleteConversation(target.room._id);
            }
        } catch (error) {
            confirmBusyRef.current = false;
            confirmFailedRef.current = true;
            setConfirmBusy(false);
            showToast({
                type: "error",
                message: getLocalizedErrorMessage(
                    error,
                    t(
                        target.type === "leave"
                            ? "group.leaveError"
                            : "sidebar.deleteChatError",
                    ),
                ),
            });
            return;
        }
        confirmBusyRef.current = false;
        confirmFailedRef.current = false;
        setConfirmBusy(false);
        setConfirmTarget(null);
        removeRoom(target.room._id);
        showToast({
            type: "success",
            message: t(
                target.type === "leave"
                    ? "sidebar.feedback.leaveSuccess"
                    : "sidebar.feedback.deleteSuccess",
            ),
        });
        requestFocus(focusIntentAfter);
    };

    const handleOpenArchived = () => {
        setShowArchived(true);
        requestFocus({ kind: "back" });
    };

    const handleBackToChats = () => {
        setShowArchived(false);
        requestFocus(
            archived.length > 0
                ? { kind: "archivedEntry" }
                : { kind: "heading" },
        );
    };

    const renderConversationRow = (room: Room) => {
        const displayName = getRoomDisplayName(room);
        const avatar = getRoomAvatar(room);
        return (
            <ConversationRow
                key={room._id}
                room={room}
                displayName={displayName}
                avatarSrc={avatar.src}
                avatarName={avatar.name}
                isDmOnline={isDmOnline(room)}
                isActive={activeRoom === room._id}
                unread={unreadCounts[room._id] ?? room.unreadCount ?? 0}
                mentions={
                    mentionUnreadCounts[room._id] ??
                    room.mentionUnreadCount ??
                    0
                }
                onSelect={() => onSelectRoom(room._id)}
                registerOpenButton={registerOpenButton}
                registerTrigger={registerTriggerButton}
                onTogglePin={() => {
                    void handleTogglePin(room);
                }}
                onToggleMute={() => {
                    void handleToggleMute(room);
                }}
                onMarkUnread={() => {
                    void handleMarkUnread(room);
                }}
                onToggleArchive={() => {
                    void handleToggleArchive(room);
                }}
                onRequestLeave={() =>
                    requestConfirmation("leave", room)
                }
                onRequestDelete={() =>
                    requestConfirmation("delete", room)
                }
                leaveBlockedReason={getLeaveBlockedReason(room)}
            />
        );
    };

    const confirmRoom = confirmTarget?.room ?? null;
    const confirmLabel = confirmBusy
        ? t(
              confirmTarget?.type === "leave"
                  ? "group.leaving"
                  : "sidebar.deletingChat",
          )
        : confirmTarget?.type === "leave"
          ? t("group.leave")
          : t("common:actions.delete");

    return (
        <>
            <div className="flex-1 overflow-y-auto custom-scrollbar pb-4">
                <h2 ref={listHeadingRef} tabIndex={-1} className="sr-only">
                    {t("sidebar.title")}
                </h2>

                {showArchived ? (
                    <ArchivedConversations
                        rooms={archived}
                        onBack={handleBackToChats}
                        backButtonRef={backButtonRef}
                        renderRow={renderConversationRow}
                    />
                ) : (
                    <>
                        {pinned.length > 0 && (
                            <section aria-labelledby="sidebar-pinned-heading">
                                <div className="px-4 py-1.5">
                                    <h3
                                        id="sidebar-pinned-heading"
                                        className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider"
                                    >
                                        {t("sidebar.sections.pinned")}
                                    </h3>
                                </div>
                                <ul className="px-2 space-y-1.5">
                                    {pinned.map(renderConversationRow)}
                                </ul>
                            </section>
                        )}

                        {recent.length > 0 && (
                            <section aria-labelledby="sidebar-recent-heading">
                                <div className="px-4 py-1.5">
                                    <h3
                                        id="sidebar-recent-heading"
                                        className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider"
                                    >
                                        {t("sidebar.sections.recent")}
                                    </h3>
                                </div>
                                <ul className="px-2 space-y-1.5">
                                    {recent.map(renderConversationRow)}
                                </ul>
                            </section>
                        )}

                        {archived.length > 0 && (
                            <div className="px-2 pt-2">
                                <button
                                    ref={archivedEntryRef}
                                    type="button"
                                    onClick={handleOpenArchived}
                                    aria-label={
                                        archivedUnreadHint
                                            ? t(
                                                  "sidebar.archived.entryAriaUnread",
                                                  {
                                                      count: archived.length,
                                                  },
                                              )
                                            : t("sidebar.archived.entryAria", {
                                                  count: archived.length,
                                              })
                                    }
                                    title={
                                        archivedUnreadHint
                                            ? t(
                                                  "sidebar.archived.unreadHint",
                                              )
                                            : undefined
                                    }
                                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-high ${focusRingClasses}`}
                                >
                                    <span className="flex min-w-0 items-center gap-2">
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className="h-4 w-4 shrink-0"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            strokeWidth={2}
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="M4 7h16v13H4V7Zm3-3h10v3H7V4Z"
                                            />
                                        </svg>
                                        <span className="truncate">
                                            {t("sidebar.sections.archived")}
                                        </span>
                                        {archivedUnreadHint && (
                                            <span
                                                className="h-2 w-2 shrink-0 rounded-full bg-primary"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </span>
                                    <span className="shrink-0 rounded-full bg-surface-container-high px-2 py-0.5 text-xs text-on-surface-variant">
                                        {archived.length}
                                    </span>
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>

            <ConfirmDialog
                isOpen={confirmTarget !== null}
                title={
                    confirmTarget?.type === "leave"
                        ? t("group.leaveConfirmTitle")
                        : t("sidebar.deleteChatTitle")
                }
                message={
                    confirmRoom
                        ? confirmTarget?.type === "leave"
                            ? t("sidebar.leaveConfirmMessage", {
                                  name: getRoomDisplayName(confirmRoom),
                              })
                            : t("sidebar.deleteChatMessage", {
                                  name: getDmDisplayName(confirmRoom),
                              })
                        : ""
                }
                confirmLabel={confirmLabel}
                danger
                confirmDisabled={confirmBusy}
                cancelDisabled={confirmBusy}
                onConfirm={() => {
                    void handleConfirmAction();
                }}
                onCancel={closeConfirm}
            />
        </>
    );
}
