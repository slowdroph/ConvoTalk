import {
    useState,
    useRef,
    useEffect,
    useCallback,
    forwardRef,
    useImperativeHandle,
} from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { primaryActionClasses } from "../ui/buttonStyles";
import { useSocket } from "../../hooks/useSocket";
import { useAuth } from "../../hooks/useAuth";
import { useBottomNav } from "../../hooks/useBottomNav";
import { formatDuration, useAudioRecorder } from "../../hooks/useAudioRecorder";
import { getErrorMessage } from "../../utils/errors";
import { useToast } from "../../contexts/ToastContext";
import api from "../../services/api";
import EmojiPicker from "./EmojiPicker";
import MentionAutocomplete from "./MentionAutocomplete";
import { queuePendingMessage } from "../../lib/offlineStorage";
import { parseMentionTokens, getUniqueMentionUserIds } from "@shared/mentions";
import type { Message, PublicUser } from "../../types";
import type { MessageAck } from "@shared/types";

const MAX_LENGTH = 2000;
const WARN_LENGTH = 1800;
const MAX_FILES = 5;
const SEND_ACK_TIMEOUT_MS = 15_000;

interface MessageInputProps {
    roomId: string;
    replyingTo?: Message | null;
    onCancelReply?: () => void;
    isBlocked?: boolean;
    onOptimisticMessage?: (msg: Message) => void;
    onOptimisticFailed?: (clientMessageId: string) => void;
    participants?: PublicUser[];
    toolbarStart?: ReactNode;
}

export interface MessageInputHandle {
    insertText: (text: string) => void;
}

const ALLOWED_DROP_TYPES = [
    "image/",
    "audio/",
    "application/pdf",
    "text/plain",
    "application/json",
];

function isAllowedFile(file: File): boolean {
    return ALLOWED_DROP_TYPES.some(
        (t) => file.type === t || file.type.startsWith(t),
    );
}

const MessageInput = forwardRef<MessageInputHandle, MessageInputProps>(
    function MessageInput(
        {
            roomId,
            replyingTo,
            onCancelReply,
            isBlocked = false,
            onOptimisticMessage,
            onOptimisticFailed,
            participants = [],
            toolbarStart,
        }: MessageInputProps,
        ref,
    ) {
    const { t } = useTranslation("chat");
    const [message, setMessage] = useState("");
    const { socket, connected } = useSocket();
    const { user } = useAuth();
    const { showToast } = useToast();
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const [isTyping, setIsTyping] = useState(false);
    const [error, setError] = useState("");
    const [files, setFiles] = useState<File[]>([]);
    const [uploading, setUploading] = useState(false);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [actionsOpen, setActionsOpen] = useState(false);
    const [focused, setFocused] = useState(false);
    const [dragDepth, setDragDepth] = useState(0);
    const [dragging, setDragging] = useState(false);
    const [mentionQuery, setMentionQuery] = useState("");
    const [mentionActive, setMentionActive] = useState(false);
    const [mentionCaretPos, setMentionCaretPos] = useState(0);
    const [mentionPosition, setMentionPosition] = useState({ left: 0, top: 0 });
    const fileInputRef = useRef<HTMLInputElement>(null);
    const dropZoneRef = useRef<HTMLFormElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const actionsButtonRef = useRef<HTMLButtonElement>(null);
    const actionsTrayRef = useRef<HTMLDivElement>(null);
    const { setComposerActive } = useBottomNav();

    const offline = !navigator.onLine || !connected;
    const quotaBlocked = Boolean(
        user &&
            !user.verified &&
            user.messageQuota &&
            user.messageQuota.remaining <= 0,
    );

    useEffect(() => {
        if (!actionsOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (
                actionsTrayRef.current?.contains(target) ||
                actionsButtonRef.current?.contains(target)
            ) {
                return;
            }
            setActionsOpen(false);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setActionsOpen(false);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [actionsOpen]);

    const resizeTextarea = useCallback(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }, []);

    useEffect(() => {
        resizeTextarea();
    }, [message, resizeTextarea]);

    useImperativeHandle(
        ref,
        () => ({
            insertText: (text: string) => {
                setMessage((prev) =>
                    prev.trim() ? `${prev.trimEnd()} ${text}` : text,
                );
                requestAnimationFrame(() => {
                    textareaRef.current?.focus();
                });
            },
        }),
        [],
    );

    const handleTyping = useCallback(() => {
        if (!socket) return;

        if (!isTyping) {
            setIsTyping(true);
            socket.emit("typing", { roomId, isTyping: true });
        }

        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }

        typingTimeoutRef.current = setTimeout(() => {
            setIsTyping(false);
            socket.emit("typing", { roomId, isTyping: false });
        }, 4000);
    }, [socket, isTyping, roomId]);

    const handleMentionSelect = useCallback(
        (selectedUser: PublicUser) => {
            const textarea = textareaRef.current;
            if (!textarea) return;

            const atIndex = message.lastIndexOf("@", mentionCaretPos - 1);
            if (atIndex === -1) return;

            const beforeMention = message.slice(0, atIndex);
            const afterMention = message.slice(mentionCaretPos);

            const newMessage = `${beforeMention}@${selectedUser.name} ${afterMention}`;
            setMessage(newMessage);
            setMentionActive(false);
            setMentionQuery("");

            requestAnimationFrame(() => {
                const newCaretPos = atIndex + selectedUser.name.length + 2;
                textarea.focus();
                textarea.setSelectionRange(newCaretPos, newCaretPos);
                handleTyping();
            });
        },
        [message, mentionCaretPos, handleTyping],
    );

    const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const newValue = e.target.value;
        setMessage(newValue);
        setError("");
        handleTyping();

        const caretPos = e.target.selectionStart;
        const atIndex = newValue.lastIndexOf("@", caretPos - 1);

        if (atIndex !== -1) {
            const prevChar = atIndex > 0 ? newValue[atIndex - 1] : "";
            const isWordChar = /[\w]/.test(prevChar);
            if (!isWordChar) {
                const afterAt = newValue.slice(atIndex + 1, caretPos);
                if (!afterAt.includes(" ") && !afterAt.includes("\n")) {
                    const rect = e.target.getBoundingClientRect();
                    setMentionQuery(afterAt.toLowerCase());
                    setMentionCaretPos(caretPos);
                    setMentionActive(true);
                    setMentionPosition({ left: rect.left, top: rect.top });
                    return;
                }
            }
        }
        setMentionActive(false);
        setMentionQuery("");
    };

    const handleTextareaKeyDown = (
        e: React.KeyboardEvent<HTMLTextAreaElement>,
    ) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
        }
        if (e.key === "Escape") {
            setMentionActive(false);
            setMentionQuery("");
        }
    };

    useEffect(() => {
        return () => {
            if (typingTimeoutRef.current) {
                clearTimeout(typingTimeoutRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (!dragging) return;
        const handleDragOverGlobal = (e: DragEvent) => {
            e.preventDefault();
        };
        const handleDropGlobal = (e: DragEvent) => {
            e.preventDefault();
            setDragDepth(0);
            setDragging(false);
        };
        window.addEventListener("dragover", handleDragOverGlobal);
        window.addEventListener("drop", handleDropGlobal);
        return () => {
            window.removeEventListener("dragover", handleDragOverGlobal);
            window.removeEventListener("drop", handleDropGlobal);
        };
    }, [dragging]);

    const addFiles = (incoming: File[]) => {
        const valid = incoming
            .filter(isAllowedFile)
            .filter((f) => f.size <= 10 * 1024 * 1024);
        const rejected = incoming.length - valid.length;
        const remaining = MAX_FILES - files.length;
        setFiles((prev) => [...prev, ...valid.slice(0, remaining)]);
        if (rejected > 0) {
            showToast({
                type: "error",
                message: t("input.fileRejected", { count: rejected }),
            });
        }
        if (incoming.length > remaining) {
            showToast({
                type: "error",
                message: t("input.maxFiles", { count: MAX_FILES }),
            });
        }
        setError("");
    };

    const handleDragEnter = (e: React.DragEvent) => {
        e.preventDefault();
        setDragDepth((d) => d + 1);
        setDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setDragDepth((d) => Math.max(0, d - 1));
        if (dragDepth - 1 <= 0) {
            setDragging(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragDepth(0);
        setDragging(false);
        const dropped = Array.from(e.dataTransfer.files || []);
        if (dropped.length > 0) {
            addFiles(dropped);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = Array.from(e.target.files || []);
        const remaining = MAX_FILES - files.length;
        setFiles((prev) => [...prev, ...selected.slice(0, remaining)]);
        e.target.value = "";
        setError("");
    };

    const removeFile = (index: number) => {
        setFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const hasFiles = files.length > 0;
        const trimmed = message.trim();
        if (!trimmed && !hasFiles) return;
        if (isBlocked) return;
        if (quotaBlocked) {
            setError(t("input.quotaBlocked"));
            return;
        }
        if (trimmed.length > MAX_LENGTH) {
            setError(t("input.tooLong", { count: MAX_LENGTH }));
            return;
        }

        setActionsOpen(false);

        if (offline) {
            if (hasFiles) {
                setError(t("input.offlineWithFiles"));
                return;
            }
            await queuePendingMessage(roomId, trimmed);
            setMessage("");
            showToast({
                type: "info",
                message: t("input.offlineQueued"),
            });
            return;
        }

        let attachments: {
            url: string;
            filename: string;
            mimetype: string;
            size: number;
        }[] = [];

        if (hasFiles) {
            setUploading(true);
            setError("");
            try {
                const formData = new FormData();
                for (const file of files) {
                    formData.append("files", file);
                }
                const { data } = await api.post(
                    `/messages/${roomId}/attachments`,
                    formData,
                    {
                        headers: { "Content-Type": "multipart/form-data" },
                    },
                );
                attachments = data.files;
            } catch (err: unknown) {
                setError(getErrorMessage(err, t("input.uploadError")));
                setUploading(false);
                return;
            }
        }

        const clearInput = () => {
            setMessage("");
            setFiles([]);
            setMentionActive(false);
            setMentionQuery("");
            if (onCancelReply) onCancelReply();
            if (typingTimeoutRef.current) {
                clearTimeout(typingTimeoutRef.current);
            }
            setIsTyping(false);
            socket?.emit("typing", { roomId, isTyping: false });
        };

        const clientMessageId = crypto.randomUUID();

        if (socket && user) {
            // UI otimista: exibe a mensagem imediatamente com status "pending"
            // e limpa o input sem esperar a confirmaÃ§Ã£o do servidor.
            const mentionParticipants = participants.map((p) => ({
                _id: p._id,
                name: p.name,
            }));
            const mentionTokens = parseMentionTokens(trimmed, mentionParticipants);
            const mentionIds = getUniqueMentionUserIds(mentionTokens);

            const optimistic: Message = {
                _id: `temp-${clientMessageId}`,
                sender: {
                    _id: user._id,
                    name: user.name,
                    avatar: user.avatar || "",
                    status: user.status || "",
                },
                content: trimmed,
                room: roomId,
                deleted: false,
                edited: false,
                reactions: {},
                attachments,
                readBy: [],
                mentions: mentionIds,
                parentMessage: replyingTo
                    ? {
                          _id: replyingTo._id,
                          sender: replyingTo.sender,
                          content: replyingTo.content,
                          attachments: replyingTo.attachments,
                          deleted: replyingTo.deleted,
                      }
                    : null,
                clientMessageId,
                status: "pending",
                createdAt: new Date().toISOString(),
            };
            onOptimisticMessage?.(optimistic);
            clearInput();
            setUploading(false);

            const failOptimistic = (message = t("input.sendError")) => {
                onOptimisticFailed?.(clientMessageId);
                showToast({
                    type: "error",
                    message,
                });
                setMessage((prev) => prev || trimmed);
            };

            const ackTimeout = setTimeout(failOptimistic, SEND_ACK_TIMEOUT_MS);

            socket.emit(
                replyingTo ? "reply" : "message",
                replyingTo
                    ? {
                          roomId,
                          parentId: replyingTo._id,
                          content: trimmed,
                          attachments,
                          clientMessageId,
                      }
                    : {
                          roomId,
                          content: trimmed,
                          attachments,
                          clientMessageId,
                      },
                (response: MessageAck) => {
                    clearTimeout(ackTimeout);
                    if (response?.error) {
                        failOptimistic(
                            response.code === "MESSAGE_QUOTA_EXCEEDED"
                                ? t("input.quotaLimitReached")
                                : t("input.sendError"),
                        );
                        return;
                    }
                },
            );
            return;
        }

        if (!hasFiles && trimmed) {
            await queuePendingMessage(roomId, trimmed);
            setMessage("");
            if (onCancelReply) onCancelReply();
            setUploading(false);
            showToast({
                type: "info",
                message: t("input.offlineQueued"),
            });
            return;
        }
        setUploading(false);
    };

    const handleAudioFinish = async (blob: Blob) => {
        setError("");

        if (quotaBlocked) {
            setError(t("input.quotaBlocked"));
            return;
        }

        if (offline) {
            setError(t("input.offlineAudio"));
            return;
        }

        const file = new File([blob], `audio-${Date.now()}.webm`, {
            type: blob.type || "audio/webm",
        });

        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("files", file);
            const { data } = await api.post(
                `/messages/${roomId}/attachments`,
                formData,
                { headers: { "Content-Type": "multipart/form-data" } },
            );
            const attachments = data.files;
            const clientMessageId = crypto.randomUUID();
            if (socket) {
                socket.emit(
                    replyingTo ? "reply" : "message",
                    replyingTo
                        ? {
                              roomId,
                              parentId: replyingTo._id,
                              content: "",
                              attachments,
                              clientMessageId,
                          }
                        : { roomId, content: "", attachments, clientMessageId },
                    (response: MessageAck) => {
                        setUploading(false);
                        if (response?.error) {
                            setError(
                                response.code === "MESSAGE_QUOTA_EXCEEDED"
                                    ? t("input.quotaLimitReached")
                                    : t("input.audioError"),
                            );
                        } else {
                            if (onCancelReply) onCancelReply();
                        }
                    },
                );
            } else {
                setUploading(false);
            }
        } catch (err) {
            setError(getErrorMessage(err, t("input.audioError")));
            setUploading(false);
        }
    };

    const {
        start,
        stop,
        cancel,
        isRecording: isRecordingAudio,
        elapsed,
        error: recorderError,
    } = useAudioRecorder({ onFinish: handleAudioFinish });

    const composerActive =
        focused ||
        actionsOpen ||
        uploading ||
        isRecordingAudio ||
        message.trim().length > 0 ||
        files.length > 0 ||
        Boolean(replyingTo);

    useEffect(() => {
        setComposerActive(composerActive);
    }, [composerActive, setComposerActive]);

    useEffect(() => {
        return () => setComposerActive(false);
    }, [setComposerActive]);

    const recordPointerIdRef = useRef<number | null>(null);

    useEffect(() => {
        const handlePointerUp = (event: PointerEvent) => {
            if (
                recordPointerIdRef.current === null ||
                event.pointerId !== recordPointerIdRef.current
            ) {
                return;
            }
            recordPointerIdRef.current = null;
            stop(true);
        };
        const handlePointerCancel = (event: PointerEvent) => {
            if (
                recordPointerIdRef.current === null ||
                event.pointerId !== recordPointerIdRef.current
            ) {
                return;
            }
            recordPointerIdRef.current = null;
            cancel();
        };
        const handleWindowBlur = () => {
            if (recordPointerIdRef.current === null) return;
            recordPointerIdRef.current = null;
            cancel();
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || recordPointerIdRef.current === null) {
                return;
            }
            recordPointerIdRef.current = null;
            cancel();
        };
        window.addEventListener("pointerup", handlePointerUp);
        window.addEventListener("pointercancel", handlePointerCancel);
        window.addEventListener("blur", handleWindowBlur);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("pointerup", handlePointerUp);
            window.removeEventListener("pointercancel", handlePointerCancel);
            window.removeEventListener("blur", handleWindowBlur);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [stop, cancel]);

    const showMic =
        !isRecordingAudio &&
        !uploading &&
        message.trim() === "" &&
        files.length === 0;
    const micDisabled = isBlocked || quotaBlocked || offline;

    const handleRecordStart = (event: React.PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        if (micDisabled || isRecordingAudio) return;
        setError("");
        setActionsOpen(false);
        recordPointerIdRef.current = event.pointerId;
        void start();
    };

    useEffect(() => {
        if (recorderError) setError(recorderError);
    }, [recorderError]);

    const charCount = message.length;
    const isOverLimit = charCount > MAX_LENGTH;
    const isNearLimit = charCount > WARN_LENGTH && charCount <= MAX_LENGTH;
    const canSubmit =
        !uploading &&
        !isBlocked &&
        !quotaBlocked &&
        (message.trim().length > 0 || files.length > 0);

    return (
        <form
            ref={dropZoneRef}
            onSubmit={handleSubmit}
            onDragEnter={handleDragEnter}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className="relative px-3 sm:px-4 pt-2 sm:pt-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-noir-border bg-noir-surface shrink-0"
        >
            {dragging && (
                <div className="absolute inset-0 z-20 bg-emerald-500/10 border-2 border-dashed border-emerald-500 rounded-xl flex items-center justify-center pointer-events-none dark:bg-emerald-600/10 dark:border-emerald-500">
                    <div className="flex flex-col items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-10 w-10"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                            />
                        </svg>
                        <p className="text-sm font-medium">
                            {t("input.dropFiles")}
                        </p>
                        <p className="text-xs opacity-80">
                            {t("input.dropHint")}
                        </p>
                    </div>
                </div>
            )}
            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-1.5 rounded-lg text-xs mb-2 dark:bg-red-500/10 dark:border-red-500/50 dark:text-red-400">
                    {error}
                </div>
            )}

            {replyingTo && (
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-2 dark:bg-noir-surface-alt dark:border-noir-border">
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            {t("input.replyingTo", {
                                name:
                                    replyingTo.sender?.name ||
                                    t("input.messageFallback"),
                            })}
                        </p>
                        <p className="text-xs text-slate-500 truncate dark:text-noir-text-muted">
                            {replyingTo.content ||
                                (replyingTo.attachments &&
                                replyingTo.attachments.length > 0
                                    ? t("input.attachment")
                                    : "")}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onCancelReply}
                        disabled={uploading}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-600 disabled:opacity-50 dark:text-noir-text-muted dark:hover:text-noir-text-bright"
                        title={t("input.cancelReply")}
                        aria-label={t("input.cancelReply")}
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
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </div>
            )}

            {files.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                    {files.map((file, i) => (
                        <span
                            key={`${file.name}-${i}`}
                            className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg pl-2 pr-1.5 py-1 max-w-48 dark:bg-noir-surface-alt dark:border-noir-border"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M15.172 7.586a2 2 0 102.828 2.828l-6.364 6.364a2 2 0 11-2.828-2.828l6.364-6.364a4 4 0 015.657 5.657l-6.364 6.364a4 4 0 01-5.657-5.657l.707-.707"
                                />
                            </svg>
                            <span className="text-xs text-slate-900 truncate dark:text-noir-text-bright">
                                {file.name}
                            </span>
                            <button
                                type="button"
                                onClick={() => removeFile(i)}
                                disabled={uploading}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-600 disabled:opacity-50 dark:text-noir-text-muted dark:hover:text-noir-text-bright"
                                title={t("input.removeFile")}
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="h-3.5 w-3.5"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M6 18L18 6M6 6l12 12"
                                    />
                                </svg>
                            </button>
                        </span>
                    ))}
                </div>
            )}

            {!isRecordingAudio && (
                <div
                    ref={actionsTrayRef}
                    id="composer-actions"
                    role="group"
                    aria-label={t("input.actions")}
                    className={`${
                        actionsOpen ? "flex" : "hidden"
                    } sm:flex items-center gap-2 mb-2 sm:mb-3`}
                >
                    <div className="flex items-center bg-slate-100 border border-slate-200 rounded-2xl p-1 dark:bg-noir-surface-alt dark:border-noir-border">
                        {toolbarStart}
                        <div className="relative shrink-0">
                            <button
                                type="button"
                                onClick={() => setEmojiOpen((prev) => !prev)}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-200 hover:text-yellow-600 dark:text-noir-text-muted dark:hover:bg-noir-card dark:hover:text-emerald-400"
                            title={t("input.emoji")}
                            aria-label={t("input.openEmoji")}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4 sm:h-5 sm:w-5"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                            </svg>
                        </button>
                        {emojiOpen && (
                            <EmojiPicker
                                onSelect={(emoji) => {
                                    setMessage((prev) => prev + emoji);
                                    setEmojiOpen(false);
                                    handleTyping();
                                }}
                                onClose={() => setEmojiOpen(false)}
                            />
                        )}
                    </div>
                    <input
                        ref={fileInputRef}
                        type="file"
                        name="file"
                        id="file"
                        multiple
                        accept="image/*,.pdf,.txt,.json,audio/*"
                        onChange={handleFileChange}
                        disabled={
                            uploading ||
                            files.length >= MAX_FILES ||
                            isRecordingAudio
                        }
                        className="hidden"
                    />
                    <button
                        type="button"
                        onClick={() => {
                            setActionsOpen(false);
                            fileInputRef.current?.click();
                        }}
                        disabled={
                            uploading ||
                            files.length >= MAX_FILES ||
                            quotaBlocked ||
                            isRecordingAudio
                        }
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-200 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:text-noir-text-muted dark:hover:bg-noir-card dark:hover:text-emerald-400"
                        title={t("input.attachFile")}
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-4 w-4 sm:h-5 sm:w-5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M15.172 7.586a2 2 0 102.828 2.828l-6.364 6.364a2 2 0 11-2.828-2.828l6.364-6.364a4 4 0 015.657 5.657l-6.364 6.364a4 4 0 01-5.657-5.657l.707-.707"
                            />
                        </svg>
                    </button>
                    </div>
                    <div className="flex-1" />
                    {(isNearLimit || isOverLimit) && (
                        <span
                            className={`text-xs ${
                                isOverLimit
                                    ? "text-red-600 font-semibold dark:text-red-400"
                                    : "text-yellow-500 dark:text-yellow-400"
                            }`}
                        >
                            {charCount}/{MAX_LENGTH}
                        </span>
                    )}
                </div>
            )}
            <div className="flex gap-2 items-end">
                {!isRecordingAudio && (
                    <button
                        ref={actionsButtonRef}
                        type="button"
                        onClick={() => setActionsOpen((prev) => !prev)}
                        aria-expanded={actionsOpen}
                        aria-controls="composer-actions"
                        aria-label={t("input.actions")}
                        title={t("input.actions")}
                        className={`sm:hidden h-11 w-11 shrink-0 rounded-2xl border flex items-center justify-center transition-colors ${
                            actionsOpen
                                ? "bg-emerald-600/15 border-emerald-600/40 text-emerald-600 dark:border-emerald-500/40 dark:text-emerald-400"
                                : "bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-900 dark:bg-noir-surface-alt dark:border-noir-border dark:text-noir-text-muted dark:hover:text-noir-text-bright"
                        }`}
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className={`h-5 w-5 transition-transform ${
                                actionsOpen ? "rotate-45" : ""
                            }`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 5v14M5 12h14"
                            />
                        </svg>
                    </button>
                )}
                <textarea
                    ref={textareaRef}
                    name="message"
                    id="message"
                    value={message}
                    aria-label={t("input.writeMessage")}
                    rows={1}
                    onChange={handleTextareaChange}
                    onKeyDown={handleTextareaKeyDown}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={
                        isBlocked
                            ? t("input.blockedPlaceholder")
                            : quotaBlocked
                                ? t("input.quotaBlockedPlaceholder")
                                : uploading
                                    ? t("input.uploadingPlaceholder")
                                    : files.length > 0
                                        ? t("input.captionPlaceholder")
                                        : t("input.placeholder")
                    }
                    disabled={uploading || isBlocked || isRecordingAudio}
                    maxLength={MAX_LENGTH + 100}
                    className="min-h-11 flex-1 min-w-0 px-3 sm:px-5 py-2 sm:py-2.5 bg-surface-container-lowest border border-outline-variant rounded-2xl text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary transition resize-none overflow-y-hidden max-h-30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                />
                {isRecordingAudio ? (
                    <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-2 h-11 pl-3 pr-1.5 rounded-2xl bg-zinc-800/60 border border-zinc-700">
                            <span
                                className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0"
                                aria-hidden
                            />
                            <span className="text-sm text-white tabular-nums font-medium">
                                {formatDuration(elapsed)}
                            </span>
                            {recorderError && (
                                <span className="text-xs text-red-400 max-w-32 truncate">
                                    {recorderError}
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={cancel}
                                aria-label={t("recorder.cancel")}
                                title={t("recorder.cancel")}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-zinc-700 text-zinc-200 transition-colors hover:bg-zinc-600"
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
                                        d="M6 18L18 6M6 6l12 12"
                                    />
                                </svg>
                            </button>
                        </div>
                    </div>
                ) : showMic ? (
                    <button
                        type="button"
                        onPointerDown={handleRecordStart}
                        disabled={micDisabled}
                        aria-label={t("input.recordVoice")}
                        title={t("input.recordVoice")}
                        className="w-11 h-11 shrink-0 rounded-2xl border flex items-center justify-center transition-colors touch-action-none disabled:opacity-30 disabled:cursor-not-allowed bg-slate-100 border-slate-200 text-slate-500 hover:text-red-600 hover:bg-slate-200 dark:bg-noir-surface-alt dark:border-noir-border dark:text-noir-text-muted dark:hover:text-red-400 dark:hover:bg-noir-card"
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
                                d="M19 11a7 7 0 01-14 0m7 7v4m-4 0h8M12 11a2 2 0 002-2V6a2 2 0 10-4 0v3a2 2 0 002 2z"
                            />
                        </svg>
                    </button>
                ) : (
                    <button
                        type="submit"
                        disabled={!canSubmit}
                        aria-label={t("input.send")}
                        className={`w-11 h-11 rounded-2xl active:scale-95 disabled:opacity-30 flex items-center justify-center shrink-0 shadow-glow-emerald transition ${primaryActionClasses}`}
                    >
                        {uploading ? (
                            <div className="w-5 h-5 border-2 border-on-accent border-t-transparent rounded-full animate-spin" />
                        ) : (
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4 sm:h-5 sm:w-5"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                            >
                                <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
                            </svg>
                        )}
                    </button>
                )}
            </div>
            {mentionActive && participants.length > 0 && (
                <MentionAutocomplete
                    isOpen={mentionActive}
                    participants={participants}
                    currentUserId={user?._id || ""}
                    query={mentionQuery}
                    onSelect={handleMentionSelect}
                    onClose={() => setMentionActive(false)}
                    position={mentionPosition}
                />
            )}
        </form>
        );
    },
);

export default MessageInput;
