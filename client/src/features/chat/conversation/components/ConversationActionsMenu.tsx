import { useId } from "react";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import DropdownMenu from "../../../../components/ui/DropdownMenu";
import { focusRingClasses } from "../../../../components/ui/buttonStyles";
import type { Room } from "../../../../types";

interface MenuItemProps {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    describedBy?: string;
    title?: string;
}

function MenuItem({
    label,
    onClick,
    disabled = false,
    describedBy,
    title,
}: MenuItemProps) {
    return (
        <button
            type="button"
            role="menuitem"
            aria-disabled={disabled ? "true" : undefined}
            aria-describedby={describedBy}
            title={title}
            onClick={(event) => {
                if (disabled) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
                onClick();
            }}
            onKeyDown={(event) => {
                if (
                    disabled &&
                    (event.key === "Enter" || event.key === " ")
                ) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }}
            className={`flex min-h-11 w-full items-center rounded-xl px-3 py-2 text-left text-sm transition-colors ${focusRingClasses} ${
                disabled
                    ? "cursor-not-allowed text-on-surface-variant opacity-60"
                    : "text-on-surface hover:bg-surface-container-highest"
            }`}
        >
            {label}
        </button>
    );
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
    if (typeof ref === "function") {
        ref(value);
    } else if (ref && typeof ref === "object") {
        (ref as { current: T | null }).current = value;
    }
}

interface ConversationActionsMenuProps {
    room: Room;
    displayName: string;
    isActive: boolean;
    leaveBlockedReason: string | null;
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
}

export default function ConversationActionsMenu({
    room,
    displayName,
    isActive,
    leaveBlockedReason,
    registerTrigger,
    onTogglePin,
    onToggleMute,
    onMarkUnread,
    onToggleArchive,
    onRequestLeave,
    onRequestDelete,
}: ConversationActionsMenuProps) {
    const { t } = useTranslation("chat");
    const leaveReasonId = useId();
    const archived = room.preferences?.archived === true;
    const pinned = room.preferences?.pinned === true;
    const muted = room.preferences?.muted === true;
    const markedUnread = room.preferences?.markedUnread === true;
    const showPin = !archived;
    const showMarkUnread = !isActive && !markedUnread;
    const leaveDisabled = leaveBlockedReason !== null;

    return (
        <DropdownMenu
            align="right"
            trigger={(props) => (
                <button
                    {...props}
                    ref={(node) => {
                        assignRef(props.ref, node);
                        registerTrigger?.(room._id, node);
                    }}
                    type="button"
                    aria-label={t("sidebar.actions.menuFor", {
                        name: displayName,
                    })}
                    className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface ${focusRingClasses}`}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 5h.01M12 12h.01M12 19h.01"
                        />
                    </svg>
                </button>
            )}
        >
            {showPin && (
                <MenuItem
                    label={
                        pinned
                            ? t("sidebar.actions.unpin")
                            : t("sidebar.actions.pin")
                    }
                    onClick={onTogglePin}
                />
            )}
            <MenuItem
                label={
                    muted
                        ? t("sidebar.actions.unmute")
                        : t("sidebar.actions.mute")
                }
                onClick={onToggleMute}
            />
            {showMarkUnread && (
                <MenuItem
                    label={t("sidebar.actions.markUnread")}
                    onClick={onMarkUnread}
                />
            )}
            <MenuItem
                label={
                    archived
                        ? t("sidebar.actions.unarchive")
                        : t("sidebar.actions.archive")
                }
                onClick={onToggleArchive}
            />
            <div
                role="separator"
                className="my-1 h-px bg-outline-variant"
            />
            {room.type === "group" && (
                <>
                    <MenuItem
                        label={t("group.leaveGroup")}
                        onClick={onRequestLeave}
                        disabled={leaveDisabled}
                        describedBy={
                            leaveBlockedReason ? leaveReasonId : undefined
                        }
                        title={leaveBlockedReason ?? undefined}
                    />
                    {leaveBlockedReason && (
                        <p
                            id={leaveReasonId}
                            className="px-3 pb-2 text-xs leading-snug text-warning"
                        >
                            {leaveBlockedReason}
                        </p>
                    )}
                </>
            )}
            {room.type === "direct" && (
                <MenuItem
                    label={t("sidebar.actions.deleteChat")}
                    onClick={onRequestDelete}
                />
            )}
        </DropdownMenu>
    );
}
