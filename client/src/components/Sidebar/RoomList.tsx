import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import type { Room } from "../../types";
import Avatar from "../ui/Avatar";
import ConfirmDialog from "../ui/ConfirmDialog";
import Tooltip from "../ui/Tooltip";
import { formatSidebarTime } from "../../utils/format";

interface RoomListProps {
    rooms: Room[];
    activeRoom: string | null;
    onSelectRoom: (roomId: string) => void;
    onDeleteRoom: (roomId: string) => void;
    unreadCounts: Record<string, number>;
    mentionUnreadCounts: Record<string, number>;
}

export default function RoomList({
    rooms,
    activeRoom,
    onSelectRoom,
    onDeleteRoom,
    unreadCounts,
    mentionUnreadCounts,
}: RoomListProps) {
    const { t } = useTranslation("chat");
    const { user } = useAuth();
    const { onlineUsers } = useSocket();
    const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);

    const getDmDisplayName = (room: Room) => {
        const other = room.participants.find((p) => p._id !== user?._id);
        return other?.name || t("sidebar.userFallback");
    };

    const getDmAvatarUrl = (room: Room) => {
        const other = room.participants.find((p) => p._id !== user?._id);
        return other?.avatar;
    };

    const isDmOnline = (room: Room) => {
        const other = room.participants.find((p) => p._id !== user?._id);
        return other
            ? onlineUsers.some((ou) => ou.userId === other._id)
            : false;
    };

    const getRoomDisplayName = (room: Room) => {
        return room.type === "direct" ? getDmDisplayName(room) : room.name;
    };

    const getRoomAvatar = (room: Room) => {
        return room.type === "direct"
            ? { src: getDmAvatarUrl(room), name: getDmDisplayName(room) }
            : { src: room.avatar, name: room.name };
    };

    const activeCount = rooms.length;

    return (
        <div className="flex-1 overflow-y-auto custom-scrollbar pb-4">
            {/* Header */}
            <div className="px-4 py-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider dark:text-noir-text-muted">
                <span>{t("sidebar.recent")}</span>
                {activeCount > 0 && (
                    <span className="text-[10px] normal-case text-slate-400 dark:text-noir-text-muted/60">
                        {t("sidebar.active", { count: activeCount })}
                    </span>
                )}
            </div>

            {/* Lista de conversas */}
            <ul className="px-2 space-y-1.5">
                {rooms.map((room) => {
                    const displayName = getRoomDisplayName(room);
                    const avatar = getRoomAvatar(room);
                    const isActive = activeRoom === room._id;
                    const unread = unreadCounts[room._id] ?? 0;
                    const mentions = mentionUnreadCounts[room._id] ?? 0;
                    const hasUnread = unread > 0 || mentions > 0;
                    const lastTime = room.lastMessageAt || "";

                    return (
                        <li key={room._id}>
                            <div
                                className={`relative group flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl border transition-colors ${
                                    isActive
                                        ? "bg-slate-100 border-slate-200 dark:bg-noir-surface-alt/90 dark:border-emerald-600/30"
                                        : "border-transparent hover:bg-slate-50 hover:border-slate-100 dark:hover:bg-noir-surface-alt/60 dark:hover:border-noir-border/50"
                                }`}
                            >
                                {isActive && (
                                    <span
                                        className="absolute left-0 top-3 bottom-3 w-1 bg-emerald-500 rounded-r-full"
                                        aria-hidden="true"
                                    />
                                )}

                                <button
                                    onClick={() => onSelectRoom(room._id)}
                                    aria-current={isActive ? "true" : undefined}
                                    className="flex items-center gap-2.5 min-w-0 flex-1"
                                >
                                    {/* Avatar */}
                                    <div className="relative shrink-0 ml-0.5">
                                        <Avatar
                                            src={avatar.src}
                                            name={avatar.name}
                                            size="md"
                                        />
                                        {room.type === "direct" &&
                                            isDmOnline(room) && (
                                                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white dark:border-noir-surface-alt" />
                                            )}
                                    </div>

                                    {/* Conteúdo */}
                                    <div className="flex-1 min-w-0">
                                        {/* Linha 1: Nome + Timestamp */}
                                        <div className="flex items-center justify-between mb-0.5">
                                            <h2
                                                className={`text-sm truncate ${
                                                    isActive
                                                        ? "font-semibold dark:text-noir-text-bright"
                                                        : "font-medium dark:text-noir-text-bright/90"
                                                }`}
                                            >
                                                {displayName}
                                            </h2>
                                            {lastTime && (
                                                <time
                                                    className={`text-[11px] shrink-0 ml-2 ${
                                                        hasUnread
                                                            ? "text-emerald-600 font-medium dark:text-emerald-400"
                                                            : "text-slate-400 dark:text-noir-text-muted"
                                                    }`}
                                                >
                                                    {formatSidebarTime(
                                                        lastTime,
                                                    )}
                                                </time>
                                            )}
                                        </div>

                                        {/* Linha 2: Preview + Badge */}
                                        <div className="flex items-center justify-between text-xs">
                                            <p
                                                className={`truncate ${
                                                    hasUnread
                                                        ? "text-slate-700 dark:text-noir-text-bright/80"
                                                        : "text-slate-500 dark:text-noir-text-muted"
                                                }`}
                                            >
                                                {room.lastMessagePreview ||
                                                    room.description ||
                                                    (room.type === "direct"
                                                        ? ""
                                                        : room.name)}
                                            </p>
                                            {hasUnread ? (
                                                <span className="shrink-0 min-w-4 h-4 px-1 rounded-full bg-primary text-[10px] font-bold text-on-primary flex items-center justify-center ml-1 animate-popIn">
                                                    {mentions > 0
                                                        ? mentions
                                                        : unread}
                                                </span>
                                            ) : null}
                                        </div>
                                    </div>
                                </button>

                                {/* Botão deletar (DMs) */}
                                {room.type === "direct" && (
                                    <Tooltip content={t("sidebar.deleteChat")}>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setDeleteTarget(room);
                                            }}
                                            className="text-slate-400 hover:text-red-600 transition-colors p-1.5 opacity-0 group-hover:opacity-100 shrink-0 dark:text-noir-text-muted dark:hover:text-red-400 max-sm:opacity-60"
                                            aria-label={t("sidebar.deleteChatWith", {
                                                name: displayName,
                                            })}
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
                                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                                />
                                            </svg>
                                        </button>
                                    </Tooltip>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>

            {/* Modal de confirmação */}
            <ConfirmDialog
                isOpen={deleteTarget !== null}
                title={t("sidebar.deleteChatTitle")}
                message={
                    deleteTarget
                        ? t("sidebar.deleteChatMessage", {
                              name: getDmDisplayName(deleteTarget),
                          })
                        : ""
                }
                confirmLabel={t("common:actions.delete")}
                danger
                onConfirm={() => {
                    if (deleteTarget) {
                        onDeleteRoom(deleteTarget._id);
                    }
                    setDeleteTarget(null);
                }}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
}
