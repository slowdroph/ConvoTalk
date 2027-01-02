import { useTranslation } from "react-i18next";
import DropdownMenu from "../ui/DropdownMenu";
import Tooltip from "../ui/Tooltip";
import { focusRingClasses } from "../ui/buttonStyles";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import ActivityUtilityLink from "../../features/activity/components/ActivityUtilityLink";

interface ChatHeaderActionsProps {
    roomType: "group" | "direct";
    canManageGroup: boolean;
    callDisabled: boolean;
    onStartCall: (type: "audio" | "video") => void;
    isBlocked: boolean;
    onToggleBlock: () => void;
    searchOpen: boolean;
    onToggleSearch: () => void;
    onOpenExport: () => void;
    onOpenPinned: () => void;
    onOpenGroupSettings: () => void;
    onClearConversation: () => void;
    pinnedCount?: number;
}

const callButtonClass = `hidden min-h-11 min-w-11 items-center justify-center p-2 sm:inline-flex sm:p-2.5 rounded-xl transition-colors text-on-surface-variant hover:text-primary hover:bg-primary-soft disabled:opacity-40 disabled:cursor-not-allowed ${focusRingClasses}`;

const menuItemBaseClass = `flex min-h-11 w-full items-center justify-between px-3 py-2 text-xs font-medium rounded-xl transition group ${focusRingClasses}`;
const menuItemClass = `${menuItemBaseClass} text-on-surface hover:bg-primary-soft hover:text-primary`;
const dangerMenuItemClass = `${menuItemBaseClass} text-danger hover:bg-danger-soft`;

const moreButtonClass = `inline-flex min-h-11 min-w-11 items-center justify-center p-2 sm:p-2.5 rounded-xl transition-colors ${focusRingClasses}`;

export default function ChatHeaderActions({
    roomType,
    canManageGroup,
    callDisabled,
    onStartCall,
    isBlocked,
    onToggleBlock,
    searchOpen,
    onToggleSearch,
    onOpenExport,
    onOpenPinned,
    onOpenGroupSettings,
    onClearConversation,
    pinnedCount = 0,
}: ChatHeaderActionsProps) {
    const { t } = useTranslation("chat");
    const isDesktop = useMediaQuery("(min-width: 1024px)");

    return (
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {!isDesktop && (
                <ActivityUtilityLink
                    variant="icon"
                    className="lg:hidden"
                />
            )}
            {roomType === "direct" && (
                <>
                    <Tooltip
                        content={
                            callDisabled
                                ? t("header.unavailable")
                                : t("header.voiceCall")
                        }
                    >
                        <button
                            onClick={() => onStartCall("audio")}
                            disabled={callDisabled}
                            className={callButtonClass}
                            aria-label={t("header.voiceCall")}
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
                                    strokeWidth={1.8}
                                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                                />
                            </svg>
                        </button>
                    </Tooltip>
                    <Tooltip
                        content={
                            callDisabled
                                ? t("header.unavailable")
                                : t("header.videoCall")
                        }
                    >
                        <button
                            onClick={() => onStartCall("video")}
                            disabled={callDisabled}
                            className={callButtonClass}
                            aria-label={t("header.videoCall")}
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
                                    strokeWidth={1.8}
                                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                                />
                            </svg>
                        </button>
                    </Tooltip>
                    <div
                        className="hidden sm:block h-6 w-px bg-outline-variant mx-1"
                        aria-hidden="true"
                    />
                </>
            )}
            <DropdownMenu
                trigger={({ onClick, ...ariaProps }) => (
                    <Tooltip content={t("actions.conversationOptions")}>
                        <button
                            onClick={onClick}
                            {...ariaProps}
                            className={`${moreButtonClass} ${
                                ariaProps["aria-expanded"]
                                    ? "bg-primary-soft text-primary ring-1 ring-inset ring-primary-border"
                                    : "text-on-surface-variant hover:bg-primary-soft hover:text-primary"
                            }`}
                        >
                            <svg
                                className="h-5 w-5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                                />
                            </svg>
                        </button>
                    </Tooltip>
                )}
            >
                {/* Chamadas (mobile) */}
                {roomType === "direct" && (
                    <>
                        <div className="space-y-0.5 sm:hidden">
                            <button
                                onClick={() => onStartCall("audio")}
                                disabled={callDisabled}
                                className={`${menuItemClass} disabled:opacity-40 disabled:cursor-not-allowed`}
                                role="menuitem"
                            >
                                <span className="flex items-center gap-2.5">
                                    <svg
                                        className="w-4 h-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.8}
                                            d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                                        />
                                    </svg>
                                    <span>{t("header.voiceCall")}</span>
                                </span>
                                {callDisabled && (
                                    <span className="text-xs text-on-surface-variant">
                                        {t("actions.unavailable")}
                                    </span>
                                )}
                            </button>
                            <button
                                onClick={() => onStartCall("video")}
                                disabled={callDisabled}
                                className={`${menuItemClass} disabled:opacity-40 disabled:cursor-not-allowed`}
                                role="menuitem"
                            >
                                <span className="flex items-center gap-2.5">
                                    <svg
                                        className="w-4 h-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.8}
                                            d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                                        />
                                    </svg>
                                    <span>{t("header.videoCall")}</span>
                                </span>
                                {callDisabled && (
                                    <span className="text-xs text-on-surface-variant">
                                        {t("actions.unavailable")}
                                    </span>
                                )}
                            </button>
                        </div>
                        <div className="my-1.5 border-t border-outline-variant sm:hidden" />
                    </>
                )}

                {/* Grupo 1: Conteúdo & Busca */}
                <div className="space-y-0.5">
                    <button
                        onClick={onToggleSearch}
                        className={`${menuItemBaseClass} ${
                            searchOpen
                                ? "bg-primary-soft text-primary ring-1 ring-inset ring-primary-border"
                                : "text-on-surface hover:bg-primary-soft hover:text-primary"
                        }`}
                        role="menuitem"
                    >
                        <span className="flex items-center gap-2.5">
                            <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                                />
                            </svg>
                            <span>{t("actions.searchMessages")}</span>
                        </span>
                    </button>
                    <button
                        onClick={onOpenPinned}
                        className={menuItemClass}
                        role="menuitem"
                    >
                        <span className="flex items-center gap-2.5">
                            <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                                />
                            </svg>
                            <span>{t("actions.pinnedMessages")}</span>
                        </span>
                        {pinnedCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-primary-soft border border-primary-border text-xs text-primary font-mono">
                                {pinnedCount}
                            </span>
                        )}
                    </button>
                </div>

                {/* Divisor */}
                <div className="my-1.5 border-t border-outline-variant" />

                {/* Grupo 2: Ações & Exportação */}
                <div className="space-y-0.5">
                    <button
                        onClick={onOpenExport}
                        className={menuItemClass}
                        role="menuitem"
                    >
                        <span className="flex items-center gap-2.5">
                            <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                />
                            </svg>
                            <span>{t("actions.exportConversation")}</span>
                        </span>
                    </button>
                    {roomType === "group" && canManageGroup && (
                        <button
                            onClick={onOpenGroupSettings}
                            className={menuItemClass}
                            role="menuitem"
                        >
                            <span className="flex items-center gap-2.5">
                                <svg
                                    className="w-4 h-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                                    />
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                    />
                                </svg>
                                <span>{t("actions.groupSettings")}</span>
                            </span>
                        </button>
                    )}
                </div>

                {/* Divisor */}
                <div className="my-1.5 border-t border-outline-variant" />

                {/* Grupo 3: Zona de Alerta / Risco */}
                <div className="space-y-0.5">
                    {roomType === "direct" && (
                        <button
                            onClick={onToggleBlock}
                            className={dangerMenuItemClass}
                            role="menuitem"
                        >
                            <span className="flex items-center gap-2.5">
                                <svg
                                    className="w-4 h-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
                                    />
                                </svg>
                                <span>
                                    {isBlocked
                                        ? t("actions.unblockUser")
                                        : t("actions.blockUser")}
                                </span>
                            </span>
                        </button>
                    )}
                    <button
                        onClick={onClearConversation}
                        className={dangerMenuItemClass}
                        role="menuitem"
                    >
                        <span className="flex items-center gap-2.5">
                            <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                            </svg>
                            <span>{t("actions.clearConversation")}</span>
                        </span>
                    </button>
                </div>
            </DropdownMenu>
        </div>
    );
}
