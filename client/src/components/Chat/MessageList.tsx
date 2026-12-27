import { memo, useEffect, useMemo, useRef, useState } from "react";
import { primaryActionClasses } from "../ui/buttonStyles";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslation } from "react-i18next";
import MessageBubble from "./MessageBubble";
import Avatar from "../ui/Avatar";
import {
    buildMessageRows,
    formatMessageDateLabel,
} from "../../features/chat/utils/messageRows";
import { getLocale } from "../../i18n/formatters";
import type { Message, PublicUser } from "../../types";

export interface TypingUser {
    userId: string;
    name: string;
    avatar?: string;
}

interface MessageListProps {
    messages: Message[];
    typingUsers: TypingUser[];
    loading: boolean;
    loadingMore: boolean;
    hasMore: boolean;
    searchQuery?: string;
    highlightedMessageId?: string | null;
    roomType?: "group" | "direct";
    currentUserId?: string | null;
    onLoadMore: (container: HTMLDivElement | null) => void;
    onDeleteMessage: (messageId: string) => void;
    onEditMessage: (messageId: string, content: string) => void;
    onToggleReaction: (messageId: string, emoji: string) => void;
    onReply?: (message: Message) => void;
    onOpenThread?: (message: Message) => void;
    pinnedMessageIds?: string[];
    onTogglePin?: (message: Message) => void;
    participants?: PublicUser[];
}

const SCROLL_THRESHOLD = 150;
const TOP_THRESHOLD = 200;

const SKELETON_ROWS = [
    { side: "start", width: "w-40", height: "h-11" },
    { side: "end", width: "w-52", height: "h-14" },
    { side: "start", width: "w-56", height: "h-16" },
    { side: "end", width: "w-36", height: "h-10" },
    { side: "start", width: "w-48", height: "h-12" },
] as const;

function isNearBottom(el: HTMLElement): boolean {
    return el.scrollHeight - el.scrollTop - el.clientHeight < SCROLL_THRESHOLD;
}

export default memo(function MessageList({
    messages,
    typingUsers,
    loading,
    loadingMore,
    hasMore,
    searchQuery,
    highlightedMessageId,
    roomType,
    currentUserId,
    onLoadMore,
    onDeleteMessage,
    onEditMessage,
    onToggleReaction,
    onReply,
    onOpenThread,
    pinnedMessageIds = [],
    onTogglePin,
    participants,
}: MessageListProps) {
    const { t } = useTranslation("chat");
    const { t: tCommon } = useTranslation("common");
    const containerRef = useRef<HTMLDivElement>(null);
    const nearBottomRef = useRef(true);
    const scrolledInitialRef = useRef(false);
    const prevLastMessageIdRef = useRef<string | null>(null);
    const prevMessagesCountRef = useRef(messages.length);
    const lastAutoLoadRef = useRef(0);
    const [showNewBadge, setShowNewBadge] = useState(false);
    const [newCount, setNewCount] = useState(0);

    const messageRows = useMemo(() => buildMessageRows(messages), [messages]);
    const loadMoreRows = hasMore ? 1 : 0;
    const typingRows = typingUsers.length > 0 ? 1 : 0;
    const rowCount = loadMoreRows + messageRows.length + typingRows;

    const getRowKey = (index: number) => {
        let i = index;
        if (hasMore) {
            if (i === 0) return "load-more";
            i -= 1;
        }
        if (i < messageRows.length) return messageRows[i].key;
        return "typing";
    };

    const virtualizer = useVirtualizer({
        count: rowCount,
        getScrollElement: () => containerRef.current,
        estimateSize: () => 90,
        overscan: 8,
        getItemKey: getRowKey,
    });

    const highlightedRowIndex = useMemo(() => {
        if (!highlightedMessageId) return -1;
        const index = messageRows.findIndex(
            (row) =>
                row.kind === "message" &&
                row.message._id === highlightedMessageId,
        );
        return index < 0 ? -1 : index + (hasMore ? 1 : 0);
    }, [hasMore, highlightedMessageId, messageRows]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const handleScroll = () => {
            const near = isNearBottom(container);
            nearBottomRef.current = near;
            if (near) {
                setShowNewBadge(false);
                setNewCount(0);
            }
            if (
                hasMore &&
                !loadingMore &&
                container.scrollTop < TOP_THRESHOLD &&
                Date.now() - lastAutoLoadRef.current > 800
            ) {
                lastAutoLoadRef.current = Date.now();
                onLoadMore(container);
            }
        };

        container.addEventListener("scroll", handleScroll, { passive: true });
        return () => container.removeEventListener("scroll", handleScroll);
    }, [hasMore, loadingMore, onLoadMore]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container || typeof ResizeObserver === "undefined") return;

        const observer = new ResizeObserver(() => {
            if (nearBottomRef.current) {
                container.scrollTop = container.scrollHeight;
            }
        });

        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (loading || messages.length === 0 || scrolledInitialRef.current) {
            return;
        }
        scrolledInitialRef.current = true;
        requestAnimationFrame(() => {
            const container = containerRef.current;
            if (container) container.scrollTop = container.scrollHeight;
        });
    }, [loading, messages.length]);

    useEffect(() => {
        const lastId = messages[messages.length - 1]?._id ?? null;
        const prevLastId = prevLastMessageIdRef.current;
        const prevCount = prevMessagesCountRef.current;
        prevLastMessageIdRef.current = lastId;
        prevMessagesCountRef.current = messages.length;

        if (loading || !lastId || prevLastId === null) return;
        if (lastId === prevLastId || messages.length <= prevCount) return;

        if (nearBottomRef.current) {
            requestAnimationFrame(() => {
                virtualizer.scrollToIndex(rowCount - 1, {
                    align: "end",
                    behavior: "smooth",
                });
            });
        } else {
            setShowNewBadge(true);
            setNewCount((current) => current + (messages.length - prevCount));
        }
    }, [loading, messages, rowCount, virtualizer]);

    useEffect(() => {
        if (highlightedRowIndex < 0) return;
        virtualizer.scrollToIndex(highlightedRowIndex, { align: "center" });
    }, [highlightedRowIndex, virtualizer]);

    const scrollToBottom = () => {
        virtualizer.scrollToIndex(rowCount - 1, {
            align: "end",
            behavior: "smooth",
        });
        setShowNewBadge(false);
        setNewCount(0);
    };

    const handleLoadMore = () => {
        onLoadMore(containerRef.current);
    };

    const now = new Date();
    const dateLabels = {
        locale: getLocale(),
        today: tCommon("time.today"),
        yesterday: tCommon("time.yesterday"),
    };

    return (
        <div className="flex-1 relative">
            <div
                ref={containerRef}
                role="log"
                aria-live="polite"
                aria-label={t("list.ariaLabel")}
                className="absolute inset-0 overflow-y-auto overscroll-contain custom-scrollbar chat-bg-pattern px-3 sm:px-6 py-2 pt-2 sm:pt-10"
            >
                {loading ? (
                    <div
                        role="status"
                        aria-live="polite"
                        aria-label={t("list.loading")}
                        className="flex h-full flex-col justify-end gap-3 px-1 py-4"
                    >
                        {SKELETON_ROWS.map((row, index) => (
                            <div
                                key={index}
                                className={`flex items-end gap-2 ${
                                    row.side === "end"
                                        ? "justify-end"
                                        : "justify-start"
                                }`}
                            >
                                {row.side === "start" && (
                                    <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-noir-surface-alt" />
                                )}
                                <div
                                    className={`${row.width} ${row.height} animate-pulse rounded-2xl bg-slate-200 dark:bg-noir-surface-alt ${
                                        row.side === "end"
                                            ? "rounded-br-sm"
                                            : "rounded-bl-sm"
                                    }`}
                                />
                            </div>
                        ))}
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-slate-500 dark:text-noir-text-muted">
                        <p>{t("list.empty")}</p>
                    </div>
                ) : (
                    <div className="flex min-h-full flex-col justify-end">
                        <div
                            style={{
                                height: virtualizer.getTotalSize(),
                                width: "100%",
                                position: "relative",
                            }}
                        >
                            {virtualizer.getVirtualItems().map((virtualRow) => {
                                const index = virtualRow.index;
                                return (
                                    <div
                                        key={virtualRow.key}
                                        ref={virtualizer.measureElement}
                                        data-index={index}
                                        className="absolute top-0 left-0 w-full"
                                        style={{
                                            transform: `translateY(${virtualRow.start}px)`,
                                        }}
                                    >
                                        {hasMore && index === 0 ? (
                                            <div className="flex justify-center py-2">
                                                <button
                                                    onClick={handleLoadMore}
                                                    disabled={loadingMore}
                                                    className="text-sm text-slate-500 hover:text-slate-700 disabled:text-slate-400 transition-colors dark:text-noir-text-muted dark:hover:text-noir-text-bright dark:disabled:text-noir-text-muted/50"
                                                >
                                                    {loadingMore ? (
                                                        <span className="flex items-center gap-2">
                                                            <div className="w-4 h-4 border-2 dark:border-noir-text-muted border-t-transparent rounded-full animate-spin" />
                                                            {t("list.loading")}
                                                        </span>
                                                    ) : (
                                                        t("list.loadOlder")
                                                    )}
                                                </button>
                                            </div>
                                        ) : index === rowCount - 1 &&
                                          typingUsers.length > 0 ? (
                                            <div className="flex items-center gap-2 px-2 py-1">
                                                <div className="flex items-center gap-2">
                                                    {typingUsers
                                                        .slice(0, 3)
                                                        .map((u) => (
                                                            <Avatar
                                                                key={u.userId}
                                                                src={u.avatar}
                                                                name={u.name}
                                                                size="xs"
                                                            />
                                                        ))}
                                                </div>
                                                <div className="flex items-center gap-1 px-3 py-2.5 bg-white border border-slate-200/80 rounded-full shadow-sm dark:bg-noir-card dark:border-noir-border dark:shadow-bubble-sent">
                                                    <span
                                                        className="w-2 h-2 bg-slate-400 dark:bg-emerald-500/60 rounded-full"
                                                        style={{
                                                            animation:
                                                                "typingBounce 1.4s ease-in-out infinite",
                                                            animationDelay:
                                                                "0ms",
                                                        }}
                                                    />
                                                    <span
                                                        className="w-2 h-2 bg-slate-400 dark:bg-emerald-500/60 rounded-full"
                                                        style={{
                                                            animation:
                                                                "typingBounce 1.4s ease-in-out infinite",
                                                            animationDelay:
                                                                "150ms",
                                                        }}
                                                    />
                                                    <span
                                                        className="w-2 h-2 bg-slate-400 dark:bg-emerald-500/60 rounded-full"
                                                        style={{
                                                            animation:
                                                                "typingBounce 1.4s ease-in-out infinite",
                                                            animationDelay:
                                                                "300ms",
                                                        }}
                                                    />
                                                </div>
                                                <span className="text-xs text-slate-500 dark:text-noir-text-muted">
                                                    {typingUsers.length === 1
                                                        ? t("list.typingOne", {
                                                              name: typingUsers[0]
                                                                  .name,
                                                          })
                                                        : typingUsers.length ===
                                                            2
                                                          ? t(
                                                                "list.typingTwo",
                                                                {
                                                                    first: typingUsers[0]
                                                                        .name,
                                                                    second: typingUsers[1]
                                                                        .name,
                                                                },
                                                            )
                                                          : t(
                                                                "list.typingMany",
                                                                {
                                                                    first: typingUsers[0]
                                                                        .name,
                                                                    count:
                                                                        typingUsers.length -
                                                                        1,
                                                                },
                                                            )}
                                                </span>
                                            </div>
                                        ) : (
                                            (() => {
                                                const contentIndex =
                                                    index -
                                                    (hasMore ? 1 : 0);
                                                const row =
                                                    messageRows[contentIndex];
                                                if (!row) return null;
                                                if (row.kind === "date") {
                                                    const label =
                                                        formatMessageDateLabel(
                                                            row.date,
                                                            now,
                                                            dateLabels,
                                                        );
                                                    return (
                                                        <div
                                                            role="separator"
                                                            aria-label={label}
                                                            className="my-2 flex items-center gap-3 py-1"
                                                        >
                                                            <span className="h-px flex-1 bg-slate-200 dark:bg-noir-border" />
                                                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:bg-noir-surface-alt dark:text-noir-text-muted">
                                                                {label}
                                                            </span>
                                                            <span className="h-px flex-1 bg-slate-200 dark:bg-noir-border" />
                                                        </div>
                                                    );
                                                }
                                                const msg = row.message;
                                                const isLastRow =
                                                    contentIndex ===
                                                    messageRows.length - 1;
                                                return (
                                                    <div
                                                        className={
                                                            isLastRow
                                                                ? "animate-messageEnter"
                                                                : undefined
                                                        }
                                                    >
                                                        <MessageBubble
                                                            key={msg._id}
                                                            message={msg}
                                                            onDelete={
                                                                onDeleteMessage
                                                            }
                                                            onEdit={
                                                                onEditMessage
                                                            }
                                                            onToggleReaction={
                                                                onToggleReaction
                                                            }
                                                            onReply={onReply}
                                                            onOpenThread={
                                                                onOpenThread
                                                            }
                                                            onTogglePin={
                                                                onTogglePin
                                                            }
                                                            isPinned={pinnedMessageIds.includes(
                                                                msg._id,
                                                            )}
                                                            searchQuery={
                                                                searchQuery
                                                            }
                                                            highlighted={
                                                                msg._id ===
                                                                highlightedMessageId
                                                            }
                                                            roomType={
                                                                roomType ??
                                                                "group"
                                                            }
                                                            currentUserId={
                                                                currentUserId ??
                                                                ""
                                                            }
                                                            participants={
                                                                participants
                                                            }
                                                            groupPosition={
                                                                row.groupPosition
                                                            }
                                                            showHeader={
                                                                row.showHeader
                                                            }
                                                            showTime={
                                                                row.showTime
                                                            }
                                                            isLastInGroup={
                                                                row.isLastInGroup
                                                            }
                                                        />
                                                    </div>
                                                );
                                            })()
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {showNewBadge && (
                <button
                    onClick={scrollToBottom}
                    className={`absolute bottom-4 left-1/2 -translate-x-1/2 text-sm font-medium px-4 py-2 rounded-full shadow-lg dark:shadow-glow-emerald transition-colors z-10 animate-popIn ${primaryActionClasses}`}
                >
                    {newCount > 0
                        ? t("list.newMessagesCount", { count: newCount })
                        : t("list.newMessages")}
                </button>
            )}
        </div>
    );
});
