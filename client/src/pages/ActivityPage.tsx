import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { usePageTitle } from "../hooks/usePageTitle";
import { useToast } from "../contexts/ToastContext";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import Icon from "../components/ui/Icon";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../components/ui/buttonStyles";
import {
    activityFilterHref,
    parseActivityFilter,
    type ActivityFilter,
} from "../features/activity/activityFilter";
import { useActivityInbox } from "../features/activity/useActivityInbox";
import ActivityRow from "../features/activity/components/ActivityRow";
import type { ActivityItemPayload } from "../types";

const FILTERS: ActivityFilter[] = ["all", "unread"];

interface LocalAnnouncement {
    id: number;
    text: string;
}

export default function ActivityPage() {
    const { t } = useTranslation("activity");
    const { showToast } = useToast();
    const [searchParams, setSearchParams] = useSearchParams();
    const parsed = parseActivityFilter(searchParams.get("filter"));
    const { filter, canonicalize } = parsed;
    usePageTitle(t("title"));

    useEffect(() => {
        if (!canonicalize) return;
        setSearchParams({}, { replace: true });
    }, [canonicalize, setSearchParams]);

    const inbox = useActivityInbox(filter);
    const scrollRef = useRef<HTMLDivElement>(null);
    const firstRowRef = useRef<HTMLAnchorElement>(null);
    const localAnnouncementSeqRef = useRef(0);
    const [localAnnouncement, setLocalAnnouncement] =
        useState<LocalAnnouncement | null>(null);

    useEffect(() => {
        if (inbox.focusNewestNonce === 0) return;
        firstRowRef.current?.focus();
    }, [inbox.focusNewestNonce]);

    const announceLocal = (text: string) => {
        localAnnouncementSeqRef.current += 1;
        setLocalAnnouncement({
            id: localAnnouncementSeqRef.current,
            text,
        });
    };

    const handleActivate = (item: ActivityItemPayload) => {
        if (item.readAt !== null) return;
        void inbox.markItemRead(item.id).catch(() => {
            const message = t("errors.markRead");
            showToast({
                type: "error",
                message,
            });
        });
    };

    const handleMarkAll = async () => {
        try {
            await inbox.markAllRead();
        } catch {
            const message = t("errors.markAllRead");
            announceLocal(message);
            showToast({ type: "error", message });
        }
    };

    const handleShowNewActivity = () => {
        inbox.showNewActivity();
        const container = scrollRef.current;
        if (!container) return;
        if (typeof container.scrollTo === "function") {
            container.scrollTo({ top: 0, behavior: "auto" });
        }
        container.scrollTop = 0;
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col bg-background">
            <div
                ref={scrollRef}
                onScroll={(event) =>
                    inbox.handleScroll(event.currentTarget.scrollTop)
                }
                className="custom-scrollbar min-h-0 flex-1 overflow-y-auto"
            >
                <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-4 py-6 pb-8 sm:px-6 lg:py-8">
                    <header className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-col gap-1">
                            <h1 className="text-2xl font-bold tracking-tight text-on-surface">
                                {t("title")}
                            </h1>
                            <p className="text-sm text-on-surface-variant">
                                {t("subtitle")}
                            </p>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={inbox.markAllDisabled}
                            loading={inbox.markingAll}
                            onClick={() => void handleMarkAll()}
                        >
                            {!inbox.markingAll && (
                                <Icon name="check" className="text-base" />
                            )}
                            {inbox.markingAll
                                ? t("actions.markingAllRead")
                                : t("actions.markAllRead")}
                        </Button>
                    </header>

                    <div
                        aria-live="polite"
                        aria-atomic="true"
                        className="sr-only"
                    >
                        {inbox.announcement && (
                            <span key={`inbox-${inbox.announcement.id}`}>
                                {t(inbox.announcement.key, {
                                    actor: inbox.announcement.actor,
                                })}
                            </span>
                        )}
                        {localAnnouncement && (
                            <span key={`local-${localAnnouncement.id}`}>
                                {localAnnouncement.text}
                            </span>
                        )}
                    </div>

                    <nav
                        aria-label={t("filters.aria")}
                        className="inline-flex w-fit flex-wrap items-center gap-2 rounded-xl border border-outline-variant bg-surface-container p-1.5"
                    >
                        {FILTERS.map((item) => {
                            const active = filter === item;
                            return (
                                <Link
                                    key={item}
                                    to={activityFilterHref(item)}
                                    aria-current={
                                        active ? "page" : undefined
                                    }
                                    className={`inline-flex min-h-11 items-center rounded-lg px-4 text-xs font-medium transition-colors ${focusRingClasses} ${
                                        active
                                            ? primaryActionClasses
                                            : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                                    }`}
                                >
                                    {t(`filters.${item}`)}
                                </Link>
                            );
                        })}
                    </nav>

                    {inbox.countStatus === "stale" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-surface px-3 py-2.5 text-xs text-warning">
                            <div className="min-w-0">
                                <p className="font-semibold">
                                    {t("states.staleTitle")}
                                </p>
                                <p>{t("states.staleDescription")}</p>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => inbox.refreshCount()}
                            >
                                {t("states.staleRetry")}
                            </Button>
                        </div>
                    )}

                    {inbox.hasNewActivity && (
                        <div className="sticky top-2 z-10 flex justify-center">
                            <Button
                                variant="primary"
                                size="sm"
                                onClick={handleShowNewActivity}
                            >
                                <Icon
                                    name="notifications"
                                    className="text-base"
                                />
                                {t("actions.newActivity")}
                            </Button>
                        </div>
                    )}

                    {inbox.loading && inbox.items.length === 0 && (
                        <div
                            role="status"
                            aria-live="polite"
                            aria-label={t("states.loading")}
                            className="flex flex-col gap-2"
                        >
                            {Array.from({ length: 4 }).map((_, index) => (
                                <div
                                    key={index}
                                    className="animate-pulse rounded-xl border border-outline-variant bg-surface-container p-4"
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="h-10 w-10 rounded-full bg-surface-container-highest" />
                                        <div className="flex-1 space-y-2 pt-1">
                                            <div className="h-3 w-3/4 rounded bg-surface-container-highest" />
                                            <div className="h-2.5 w-1/2 rounded bg-surface-container-high" />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {!inbox.loading &&
                        inbox.error &&
                        inbox.items.length === 0 && (
                            <ErrorState
                                message={inbox.error}
                                action={
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => void inbox.retry()}
                                    >
                                        {t("actions.retry")}
                                    </Button>
                                }
                            />
                        )}

                    {!inbox.loading &&
                        !(inbox.error && inbox.items.length === 0) &&
                        inbox.items.length === 0 && (
                            <EmptyState
                                title={
                                    filter === "unread"
                                        ? t("states.emptyUnreadTitle")
                                        : t("states.emptyAllTitle")
                                }
                                description={
                                    filter === "unread"
                                        ? t("states.emptyUnreadDescription")
                                        : t("states.emptyAllDescription")
                                }
                                icon={
                                    <Icon
                                        name="notifications"
                                        className="text-3xl"
                                    />
                                }
                                action={
                                    filter === "unread" ? (
                                        <Link
                                            to={activityFilterHref("all")}
                                            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${primaryActionClasses}`}
                                        >
                                            {t("actions.viewAll")}
                                        </Link>
                                    ) : (
                                        <Link
                                            to="/chat"
                                            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${primaryActionClasses}`}
                                        >
                                            {t("actions.viewChats")}
                                        </Link>
                                    )
                                }
                            />
                        )}

                    {inbox.items.length > 0 && (
                        <>
                            {inbox.error && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error-border bg-error-surface px-3 py-2.5 text-xs text-error">
                                    <p role="alert">{inbox.error}</p>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => void inbox.retry()}
                                    >
                                        {t("actions.retry")}
                                    </Button>
                                </div>
                            )}

                            <ul
                                aria-label={t("list.aria")}
                                className="flex flex-col gap-2"
                            >
                                {inbox.items.map((item, index) => (
                                    <ActivityRow
                                        key={item.id}
                                        item={item}
                                        onActivate={handleActivate}
                                        ref={
                                            index === 0
                                                ? firstRowRef
                                                : undefined
                                        }
                                    />
                                ))}
                            </ul>

                            {inbox.loadMoreError && (
                                <p
                                    role="alert"
                                    className="text-center text-xs text-error"
                                >
                                    {inbox.loadMoreError}
                                </p>
                            )}

                            {inbox.nextCursor !== null ? (
                                <div className="flex justify-center">
                                    <button
                                        type="button"
                                        onClick={() => void inbox.loadMore()}
                                        aria-disabled={
                                            inbox.loadingMore || undefined
                                        }
                                        aria-busy={
                                            inbox.loadingMore || undefined
                                        }
                                        className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-outline-variant px-4 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-low aria-disabled:cursor-not-allowed aria-disabled:opacity-60 ${focusRingClasses}`}
                                    >
                                        {inbox.loadingMore
                                            ? t("actions.loadingMore")
                                            : inbox.loadMoreError
                                              ? t("actions.retry")
                                              : t("actions.loadMore")}
                                    </button>
                                </div>
                            ) : (
                                <p className="py-2 text-center text-xs text-on-surface-variant">
                                    {t("states.endOfList")}
                                </p>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
