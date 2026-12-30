import { useTranslation } from "react-i18next";
import type { Room } from "../../../../types";
import Avatar from "../../../../components/ui/Avatar";
import PresenceDot from "../../../../components/ui/PresenceDot";
import { focusRingClasses } from "../../../../components/ui/buttonStyles";
import { formatSidebarTime } from "../../../../utils/format";
import { selectConversationCues } from "../selectors";
import ConversationActionsMenu from "./ConversationActionsMenu";

function PinIcon() {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
        >
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 17v5M7 4h10l-1 7 3 3H5l3-3-1-7Z"
            />
        </svg>
    );
}

function MuteIcon() {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
        >
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 5 6 9H3v6h3l5 4V5Zm6 4 4 6m0-6-4 6"
            />
        </svg>
    );
}

interface ConversationRowProps {
    room: Room;
    displayName: string;
    avatarSrc?: string;
    avatarName: string;
    isDmOnline: boolean;
    isActive: boolean;
    unread: number;
    mentions: number;
    onSelect: () => void;
    registerOpenButton?: (
        roomId: string,
        node: HTMLButtonElement | null,
    ) => void;
    registerTrigger?: (
        roomId: string,
        node: HTMLButtonElement | null,
    ) => void;
    onTogglePin: () => void;
    onToggleMute: () => void;
    onMarkUnread: () => void;
    onToggleArchive: () => void;
    onRequestLeave: () => void;
    onRequestDelete: () => void;
    leaveBlockedReason: string | null;
}

export default function ConversationRow({
    room,
    displayName,
    avatarSrc,
    avatarName,
    isDmOnline,
    isActive,
    unread,
    mentions,
    onSelect,
    registerOpenButton,
    registerTrigger,
    onTogglePin,
    onToggleMute,
    onMarkUnread,
    onToggleArchive,
    onRequestLeave,
    onRequestDelete,
    leaveBlockedReason,
}: ConversationRowProps) {
    const { t } = useTranslation("chat");
    const cues = selectConversationCues({
        ...room,
        unreadCount: unread,
        mentionUnreadCount: mentions,
    });
    const lastTime = room.lastMessageAt || "";
    const preview =
        room.lastMessagePreview ||
        room.description ||
        (room.type === "direct" ? "" : room.name);

    return (
        <li>
            <div
                className={`relative group flex items-center gap-1 rounded-xl border pr-1 transition-colors ${
                    isActive
                        ? "bg-surface-container-high border-outline-variant"
                        : "border-transparent hover:bg-surface-container-low hover:border-outline-variant"
                }`}
            >
                {isActive && (
                    <span
                        className="absolute left-0 top-3 bottom-3 w-1 bg-primary rounded-r-full"
                        aria-hidden="true"
                    />
                )}

                <button
                    ref={(node) => registerOpenButton?.(room._id, node)}
                    type="button"
                    onClick={onSelect}
                    aria-current={isActive ? "true" : undefined}
                    className={`flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left ${focusRingClasses}`}
                >
                    <div className="relative shrink-0 ml-0.5">
                        <Avatar
                            src={avatarSrc}
                            name={avatarName}
                            size="md"
                        />
                        {room.type === "direct" && isDmOnline && (
                            <PresenceDot
                                online
                                size="md"
                                className="absolute -bottom-0.5 -right-0.5"
                            />
                        )}
                    </div>

                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                                <h2
                                    className={`truncate text-sm ${
                                        isActive
                                            ? "font-semibold"
                                            : "font-medium"
                                    }`}
                                >
                                    {displayName}
                                </h2>
                                {cues.pinned && (
                                    <span
                                        role="img"
                                        aria-label={t("sidebar.cues.pinned")}
                                        title={t("sidebar.cues.pinned")}
                                        className="shrink-0 text-primary"
                                    >
                                        <PinIcon />
                                    </span>
                                )}
                                {cues.muted && (
                                    <span
                                        role="img"
                                        aria-label={t("sidebar.cues.muted")}
                                        title={t("sidebar.cues.muted")}
                                        className="shrink-0 text-on-surface-variant"
                                    >
                                        <MuteIcon />
                                    </span>
                                )}
                            </div>
                            {lastTime && (
                                <time
                                    className={`text-xs shrink-0 ${
                                        cues.effectivelyUnread
                                            ? "text-presence-online font-medium"
                                            : "text-on-surface-variant"
                                    }`}
                                >
                                    {formatSidebarTime(lastTime)}
                                </time>
                            )}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                            <p
                                className={`truncate ${
                                    cues.effectivelyUnread
                                        ? "text-on-surface"
                                        : "text-on-surface-variant"
                                }`}
                            >
                                {preview}
                            </p>
                            {cues.badge?.kind === "manual" && (
                                <span
                                    role="img"
                                    aria-label={t("sidebar.cues.manualUnread")}
                                    title={t("sidebar.cues.manualUnread")}
                                    className="shrink-0 h-2.5 w-2.5 rounded-full bg-primary"
                                />
                            )}
                            {cues.badge &&
                                cues.badge.kind !== "manual" && (
                                    <span className="shrink-0 min-w-4 h-4 px-1 rounded-full bg-primary text-xs font-bold text-on-primary flex items-center justify-center animate-popIn">
                                        <span aria-hidden="true">
                                            {cues.badge.count}
                                        </span>
                                        <span className="sr-only">
                                            {cues.badge.kind === "mention"
                                                ? t("sidebar.badge.mentions", {
                                                      count: cues.badge.count,
                                                  })
                                                : t("sidebar.badge.unread", {
                                                      count: cues.badge.count,
                                                  })}
                                        </span>
                                    </span>
                                )}
                        </div>
                    </div>
                </button>

                <ConversationActionsMenu
                    room={room}
                    displayName={displayName}
                    isActive={isActive}
                    leaveBlockedReason={leaveBlockedReason}
                    registerTrigger={registerTrigger}
                    onTogglePin={onTogglePin}
                    onToggleMute={onToggleMute}
                    onMarkUnread={onMarkUnread}
                    onToggleArchive={onToggleArchive}
                    onRequestLeave={onRequestLeave}
                    onRequestDelete={onRequestDelete}
                />
            </div>
        </li>
    );
}
