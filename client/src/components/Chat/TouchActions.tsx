import { useTranslation } from "react-i18next";
import {
    EditIcon,
    PinIcon,
    ReplyIcon,
    SmileIcon,
    ThreadIcon,
    TrashIcon,
} from "./MessageIcons";
import Tooltip from "../ui/Tooltip";

interface TouchActionsProps {
    isOwn: boolean;
    isPinned: boolean;
    onTogglePicker: () => void;
    onReply?: () => void;
    onOpenThread?: () => void;
    onTogglePin?: () => void;
    onEdit: () => void;
    onDelete: () => void;
    actionsRef: React.RefObject<HTMLDivElement | null>;
    position?: { top: number; left: number } | null;
}

export default function TouchActions({
    isOwn,
    isPinned,
    onTogglePicker,
    onReply,
    onOpenThread,
    onTogglePin,
    onEdit,
    onDelete,
    actionsRef,
    position,
}: TouchActionsProps) {
    const { t } = useTranslation("chat");
    if (!position) return null;

    return (
        <div
            ref={actionsRef}
            style={{
                position: "fixed",
                top: position.top,
                left: position.left,
                transform: "translateX(-50%)",
                zIndex: 50,
            }}
            className="flex flex-wrap justify-center gap-1 max-w-[calc(100vw-1rem)] bg-surface-container border border-outline-variant rounded-lg p-1.5 shadow-lg   pointer-events-auto"
        >
            <Tooltip content={t("message.react")}>
                <button
                    type="button"
                    onClick={onTogglePicker}
                    aria-label={t("message.react")}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container-high   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                >
                    <SmileIcon />
                </button>
            </Tooltip>
            {onReply && (
                <Tooltip content={t("message.reply")}>
                    <button
                        type="button"
                        onClick={onReply}
                        aria-label={t("message.reply")}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container-high   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        <ReplyIcon />
                    </button>
                </Tooltip>
            )}
            {onOpenThread && (
                <Tooltip content={t("message.viewReplies")}>
                    <button
                        type="button"
                        onClick={onOpenThread}
                        aria-label={t("message.viewReplies")}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container-high   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        <ThreadIcon />
                    </button>
                </Tooltip>
            )}
            {onTogglePin && (
                <Tooltip
                    content={
                        isPinned ? t("message.unpin") : t("message.pin")
                    }
                >
                    <button
                        type="button"
                        onClick={onTogglePin}
                        aria-label={isPinned ? t("message.unpin") : t("message.pin")}
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring  ${isPinned ? "text-primary " : "text-on-surface-variant "}`}
                    >
                        <PinIcon filled={isPinned} />
                    </button>
                </Tooltip>
            )}
            {isOwn && (
                <>
                    <Tooltip content={t("message.edit")}>
                        <button
                            type="button"
                            onClick={onEdit}
                            aria-label={t("message.edit")}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container-high   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                            <EditIcon />
                        </button>
                    </Tooltip>
                    <Tooltip content={t("message.delete")}>
                        <button
                            type="button"
                            onClick={onDelete}
                            aria-label={t("message.delete")}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container-high   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                            <TrashIcon />
                        </button>
                    </Tooltip>
                </>
            )}
        </div>
    );
}
