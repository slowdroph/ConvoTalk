import { useTranslation } from "react-i18next";
import Avatar from "../ui/Avatar";
import CountryFlag from "../ui/CountryFlag";
import Tooltip from "../ui/Tooltip";
import { countryName } from "../../i18n/catalogs";
import { formatLastSeen } from "../../utils/formatLastSeen";
import { useBottomNav } from "../../hooks/useBottomNav";
import { focusRingClasses } from "../ui/buttonStyles";
import ChatHeaderActions from "./ChatHeaderActions";

interface ChatHeaderProps {
    roomType: "group" | "direct";
    canManageGroup: boolean;
    displayName: string;
    avatarUrl?: string;
    avatarName: string;
    isOtherOnline: boolean;
    onlineCount: number;
    participantCount: number;
    otherUserLastSeen: string | null;
    otherStatus?: string;
    otherCountry?: string;
    onOpenSidebar?: () => void;
    callDisabled: boolean;
    onStartCall: (type: "audio" | "video") => void;
    isBlocked: boolean;
    onToggleBlock: () => void;
    searchOpen: boolean;
    onToggleSearch: () => void;
    onOpenExport: () => void;
    onOpenPinned: () => void;
    onOpenGroupSettings: () => void;
    onOpenGroupInfo: () => void;
    onOpenUserInfo: () => void;
    onClearConversation: () => void;
    pinnedCount?: number;
}

export default function ChatHeader({
    roomType,
    canManageGroup,
    displayName,
    avatarUrl,
    avatarName,
    isOtherOnline,
    onlineCount,
    participantCount,
    otherUserLastSeen,
    otherStatus,
    otherCountry,
    onOpenSidebar,
    callDisabled,
    onStartCall,
    isBlocked,
    onToggleBlock,
    searchOpen,
    onToggleSearch,
    onOpenExport,
    onOpenPinned,
    onOpenGroupSettings,
    onOpenGroupInfo,
    onOpenUserInfo,
    onClearConversation,
    pinnedCount,
}: ChatHeaderProps) {
    const { t } = useTranslation("chat");
    const { manualHidden, toggleManual } = useBottomNav();

    return (
        <div className="min-h-14 sm:min-h-16 px-2 sm:px-6 py-1.5 border-b border-noir-border bg-noir-surface/90 flex items-center justify-between gap-2">
            <h2 className="text-slate-900 font-semibold flex items-center gap-2 min-w-0 flex-1 dark:text-noir-text-bright">
                {onOpenSidebar && (
                    <Tooltip content={t("header.openConversationList")}>
                        <button
                            onClick={onOpenSidebar}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-noir-text-muted dark:hover:bg-noir-surface-alt dark:hover:text-noir-text-bright lg:hidden"
                            aria-label={t("header.openConversationList")}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-5 w-5"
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
                        </button>
                    </Tooltip>
                )}
                <button
                    type="button"
                    onClick={
                        roomType === "direct"
                            ? onOpenUserInfo
                            : onOpenGroupInfo
                    }
                    className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-slate-100 dark:hover:bg-noir-surface-alt ${focusRingClasses}`}
                    title={
                        roomType === "direct"
                            ? t("header.userInfo")
                            : t("header.groupInfo")
                    }
                >
                    <Avatar
                        src={avatarUrl || undefined}
                        name={avatarName}
                        size="sm"
                    />
                    <span className="flex flex-col min-w-0 flex-1 truncate">
                        <span className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{displayName}</span>
                            {roomType === "direct" && otherCountry && (
                                <CountryFlag
                                    country={otherCountry}
                                    name={countryName(otherCountry)}
                                    className="w-5 h-4 shrink-0"
                                />
                            )}
                        </span>
                        {roomType === "direct" ? (
                            <span className="flex items-center gap-1 text-xs font-normal">
                                <span
                                    className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                                        isOtherOnline
                                            ? "bg-emerald-500"
                                            : "dark:bg-noir-border"
                                    }`}
                                />
                                <span
                                    className={
                                        isOtherOnline
                                            ? "text-emerald-400"
                                            : "dark:text-noir-text-muted"
                                    }
                                >
                                    {isOtherOnline
                                        ? t("header.online")
                                        : formatLastSeen(otherUserLastSeen)}
                                </span>
                            </span>
                        ) : (
                            <span className="text-xs font-normal dark:text-noir-text-muted">
                                {onlineCount > 0
                                    ? t("header.onlineCount", {
                                          count: onlineCount,
                                      })
                                    : t("header.participants", {
                                          count: participantCount,
                                      })}
                            </span>
                        )}
                        {roomType === "direct" && otherStatus && (
                            <span className="hidden sm:block text-xs font-normal dark:text-noir-text-muted truncate">
                                {otherStatus}
                            </span>
                        )}
                    </span>
                </button>
            </h2>
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                <Tooltip
                    content={
                        manualHidden
                            ? t("header.showNav")
                            : t("header.hideNav")
                    }
                >
                    <button
                        type="button"
                        onClick={toggleManual}
                        aria-label={
                            manualHidden
                                ? t("header.showNav")
                                : t("header.hideNav")
                        }
                        aria-pressed={manualHidden}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-noir-text-muted dark:hover:bg-noir-surface-alt dark:hover:text-noir-text-bright lg:hidden"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-5 w-5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d={manualHidden ? "M5 15l7-7 7 7" : "M19 9l-7 7-7-7"}
                            />
                        </svg>
                    </button>
                </Tooltip>
                <ChatHeaderActions
                roomType={roomType}
                canManageGroup={canManageGroup}
                callDisabled={callDisabled}
                onStartCall={onStartCall}
                isBlocked={isBlocked}
                onToggleBlock={onToggleBlock}
                searchOpen={searchOpen}
                onToggleSearch={onToggleSearch}
                onOpenExport={onOpenExport}
                onOpenPinned={onOpenPinned}
                onOpenGroupSettings={onOpenGroupSettings}
                onClearConversation={onClearConversation}
                pinnedCount={pinnedCount}
                />
            </div>
        </div>
    );
}
