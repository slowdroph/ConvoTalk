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

const EMOJI_OPTIONS = ["👍", "❤️", "😂", "😮", "😢", "👎"];

interface MessageActionsProps {
    isOwn: boolean;
    isPinned: boolean;
    showPicker: boolean;
    onTogglePicker: () => void;
    onReact: (emoji: string) => void;
    onReply?: () => void;
    onOpenThread?: () => void;
    onTogglePin?: () => void;
    onEdit: () => void;
    onDelete: () => void;
    pickerRef: React.RefObject<HTMLDivElement | null>;
}

export default function MessageActions({
    isOwn,
    isPinned,
    showPicker,
    onTogglePicker,
    onReact,
    onReply,
    onOpenThread,
    onTogglePin,
    onEdit,
    onDelete,
    pickerRef,
}: MessageActionsProps) {
    const { t } = useTranslation("chat");
    return (
        <div
            className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-0.5 bg-surface-container border border-outline-variant rounded-lg px-1.5 py-1 shadow-lg opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity   ${isOwn ? "right-full mr-1.5" : "left-full ml-1.5"}`}
        >
            {/* Emoji picker button */}
            <div className="relative flex items-center">
                <Tooltip content={t("message.react")}>
                    <button
                        type="button"
                        onClick={onTogglePicker}
                        aria-label={t("message.react")}
                        className="rounded p-1 text-on-surface-variant transition-colors hover:text-primary   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        <SmileIcon />
                    </button>
                </Tooltip>
                {showPicker && (
                    <div
                        ref={pickerRef}
                        className={`absolute z-50 bg-surface-container border border-outline-variant rounded-lg p-2 flex gap-1 shadow-lg   ${isOwn ? "right-0" : "left-0"}`}
                        style={{
                            bottom: "100%",
                            marginBottom: "4px",
                        }}
                    >
                        {EMOJI_OPTIONS.map((emoji) => (
                            <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                    onReact(emoji);
                                    onTogglePicker();
                                }}
                                aria-label={emoji}
                                className="rounded p-1 text-lg transition-colors hover:bg-surface-container-high  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                            >
                                {emoji}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            {/* Reply button */}
            {onReply && (
                <Tooltip content={t("message.reply")}>
                    <button
                        type="button"
                        onClick={onReply}
                        aria-label={t("message.reply")}
                        className="rounded p-1 text-on-surface-variant transition-colors hover:text-primary   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        <ReplyIcon />
                    </button>
                </Tooltip>
            )}
            {/* Thread button */}
            {onOpenThread && (
                <Tooltip content={t("message.viewReplies")}>
                    <button
                        type="button"
                        onClick={onOpenThread}
                        aria-label={t("message.viewReplies")}
                        className="rounded p-1 text-on-surface-variant transition-colors hover:text-primary   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        <ThreadIcon />
                    </button>
                </Tooltip>
            )}
            {/* Pin button */}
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
                        className={`rounded p-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${isPinned ? "text-primary " : "text-on-surface-variant hover:text-primary  "}`}
                    >
                        <PinIcon filled={isPinned} />
                    </button>
                </Tooltip>
            )}
            {/* Edit and delete buttons (only for own messages) */}
            {isOwn && (
                <>
                    <Tooltip content={t("message.edit")}>
                        <button
                            type="button"
                            onClick={onEdit}
                            aria-label={t("message.edit")}
                            className="rounded p-1 text-on-surface-variant transition-colors hover:text-primary   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                            <EditIcon />
                        </button>
                    </Tooltip>
                    <Tooltip content={t("message.delete")}>
                        <button
                            type="button"
                            onClick={onDelete}
                            aria-label={t("message.delete")}
                            className="rounded p-1 text-on-surface-variant transition-colors hover:text-error   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                            <TrashIcon />
                        </button>
                    </Tooltip>
                </>
            )}
        </div>
    );
}
