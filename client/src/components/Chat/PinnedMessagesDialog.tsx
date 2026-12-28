import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../services/api";
import type { Message } from "../../types";
import { getErrorMessage } from "../../utils/errors";
import { formatDate } from "../../i18n/formatters";
import Dialog from "../ui/Dialog";

interface PinnedMessagesDialogProps {
    isOpen: boolean;
    roomId: string;
    onClose: () => void;
    onOpenThread: (message: Message) => void;
    onUnpin: (messageId: string) => void;
}

interface PinnedEntry {
    message: Message;
    pinnedBy: string;
    pinnedAt: string;
}

export default function PinnedMessagesDialog({
    isOpen,
    roomId,
    onClose,
    onOpenThread,
    onUnpin,
}: PinnedMessagesDialogProps) {
    const { t } = useTranslation("chat");
    const [pinned, setPinned] = useState<PinnedEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        api.get(`/rooms/${roomId}/pinned`)
            .then(({ data }) => {
                if (!cancelled) {
                    setPinned(data.pinnedMessages ?? []);
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(
                        getErrorMessage(
                            err,
                            t("pinned.loadError"),
                        ),
                    );
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, roomId, t]);

    if (!isOpen) return null;

    return (
        <Dialog
            open={isOpen}
            title={t("pinned.title")}
            maxWidth="md"
            onClose={onClose}
        >
            <div>
                    {loading ? (
                        <div className="flex items-center justify-center py-8">
                            <div className="w-6 h-6 border-2 border-primary-border border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : error ? (
                        <p className="text-sm text-error text-center py-6">
                            {error}
                        </p>
                    ) : pinned.length === 0 ? (
                        <p className="text-sm text-on-surface-variant text-center py-6">
                            {t("pinned.empty")}
                        </p>
                    ) : (
                        <ul className="space-y-2">
                            {pinned.map((entry) => (
                                <li
                                    key={entry.pinnedAt + entry.message._id}
                                    className="flex items-start gap-2 bg-surface-container-high/60 border border-outline-variant rounded-xl p-3"
                                >
                                    <button
                                        onClick={() =>
                                            onOpenThread(entry.message)
                                        }
                                        className="flex-1 min-w-0 text-left"
                                        title={t("pinned.openThread")}
                                    >
                                        <p className="text-sm text-on-surface line-clamp-2 wrap-break-word">
                                            {entry.message.content ||
                                                (entry.message.attachments &&
                                                entry.message.attachments
                                                    .length > 0
                                                    ? t("pinned.attachment")
                                                    : "")}
                                        </p>
                                        <p className="text-xs text-on-surface-variant mt-1">
                                            {entry.message.sender?.name ||
                                                t("pinned.unknownSender")}{" "}
                                            ·{" "}
                                            {formatDate(entry.pinnedAt, {
                                                dateStyle: "short",
                                                timeStyle: "short",
                                            })}
                                        </p>
                                    </button>
                                    <button
                                        onClick={() =>
                                            onUnpin(entry.message._id)
                                        }
                                        className="p-1.5 rounded-md text-on-surface-variant hover:text-error transition-colors shrink-0"
                                        title={t("pinned.unpin")}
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
                                                d="M6 3h12M9 3v4l-3 5a2 2 0 002 2h8a2 2 0 002-2l-3-5V3M9 21h6"
                                            />
                                        </svg>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
            </div>
        </Dialog>
    );
}
