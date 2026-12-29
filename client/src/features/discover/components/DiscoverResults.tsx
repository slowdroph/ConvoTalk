import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type {
    DiscoverMode,
    DiscoverSort,
    DiscoverUser,
    FriendshipState,
} from "../../../types";
import DiscoverUserCard from "./DiscoverUserCard";
import Button from "../../../components/ui/Button";
import EmptyState from "../../../components/ui/EmptyState";
import ErrorState from "../../../components/ui/ErrorState";
import Select from "../../../components/ui/Select";
import { FOCUS_RING } from "../utils";

interface DiscoverResultsProps {
    users: DiscoverUser[];
    mode: DiscoverMode;
    loading: boolean;
    loadingMore: boolean;
    error: string | null;
    hasMore: boolean;
    hasFilters: boolean;
    sort: DiscoverSort;
    onlineIds: Set<string>;
    busyId: string | null;
    friendshipOverrides: Record<string, FriendshipState>;
    onFriendshipChange: (userId: string, next: FriendshipState) => void;
    onSortChange: (sort: DiscoverSort) => void;
    onStartConversation: (user: DiscoverUser) => void;
    onLoadMore: () => void;
    onRetry: () => void;
    onRetryMore: () => void;
    onClearFilters: () => void;
}

const SORT_OPTIONS: Array<{ value: DiscoverSort; labelKey: string }> = [
    { value: "active", labelKey: "filters.sortActive" },
    { value: "recent", labelKey: "filters.sortRecent" },
    { value: "name", labelKey: "filters.sortName" },
];

const GRID_CLASS = "grid grid-cols-1 gap-4 md:grid-cols-2";

function CardSkeleton() {
    return (
        <div className="animate-pulse rounded-xl border border-outline-variant bg-surface-container p-5 ">
            <div className="flex items-start gap-3.5">
                <div className="h-12 w-12 rounded-full bg-surface-container-highest " />
                <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-28 rounded bg-surface-container-highest " />
                    <div className="h-2.5 w-20 rounded bg-surface-container-high " />
                    <div className="h-2.5 w-24 rounded bg-surface-container-high " />
                </div>
            </div>
            <div className="mt-4 h-2.5 w-full rounded bg-surface-container-high " />
            <div className="mt-2 h-2.5 w-3/4 rounded bg-surface-container-high " />
            <div className="mt-4 h-9 w-full rounded-xl bg-surface-container-high " />
        </div>
    );
}

export default function DiscoverResults({
    users,
    mode,
    loading,
    loadingMore,
    error,
    hasMore,
    hasFilters,
    sort,
    onlineIds,
    busyId,
    friendshipOverrides,
    onFriendshipChange,
    onSortChange,
    onStartConversation,
    onLoadMore,
    onRetry,
    onRetryMore,
    onClearFilters,
}: DiscoverResultsProps) {
    const { t } = useTranslation("discover");
    const sentinelRef = useRef<HTMLDivElement>(null);
    const [hasShownResults, setHasShownResults] = useState(false);

    useEffect(() => {
        if (users.length > 0 && !hasShownResults) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setHasShownResults(true);
        }
    }, [hasShownResults, users.length]);

    useEffect(() => {
        const sentinel = sentinelRef.current;
        if (!sentinel || !hasMore || loading || loadingMore || error) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) onLoadMore();
            },
            { rootMargin: "300px" },
        );

        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [error, hasMore, loading, loadingMore, onLoadMore]);

    const header = (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 className="text-base font-bold tracking-tight text-on-surface ">
                {mode === "suggested"
                    ? t("results.titleSuggested")
                    : t("results.titleResults")}
            </h2>
            <div className="flex items-center gap-3">
                <span
                    aria-live="polite"
                    className="font-geist text-xs text-on-surface-variant "
                >
                    {t("results.count", { count: users.length })}
                </span>
                <label htmlFor="discover-sort" className="sr-only">
                    {t("filters.sort")}
                </label>
                <Select
                    id="discover-sort"
                    ariaLabel={t("filters.sort")}
                    fullWidth={false}
                    className="min-h-11"
                    value={sort}
                    onChange={(value) => onSortChange(value as DiscoverSort)}
                    options={SORT_OPTIONS.map((option) => ({
                        value: option.value,
                        label: t(option.labelKey),
                    }))}
                />
            </div>
        </div>
    );

    const loadingState = (
        <div
            role="status"
            aria-live="polite"
            aria-label={t("results.loading")}
        >
            <div className={GRID_CLASS}>
                {Array.from({ length: 6 }).map((_, index) => (
                    <CardSkeleton key={index} />
                ))}
            </div>
        </div>
    );

    if (loading && users.length === 0) {
        if (!hasShownResults) return loadingState;
        return (
            <section
                aria-label={t("results.titleResults")}
                className="space-y-4"
            >
                {header}
                {loadingState}
            </section>
        );
    }

    if (!loading && error && users.length === 0) {
        return (
            <ErrorState
                message={error}
                action={
                    <Button variant="outline" size="sm" onClick={onRetry}>
                        {t("common:actions.retry")}
                    </Button>
                }
            />
        );
    }

    if (!loading && users.length === 0) {
        const suggested = mode === "suggested";
        return (
            <EmptyState
                title={
                    suggested
                        ? t("results.emptySuggestedTitle")
                        : t("results.emptyTitle")
                }
                description={
                    suggested
                        ? t("results.emptySuggestedDescription")
                        : t("results.emptyDescription")
                }
                action={
                    hasFilters ? (
                        <Button variant="ghost" size="sm" onClick={onClearFilters}>
                            {t("results.clearFilters")}
                        </Button>
                    ) : (
                        <Link
                            to="/discover/groups"
                            className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-high px-3 py-2 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-highest ${FOCUS_RING}`}
                        >
                            {t("results.exploreGroups")}
                        </Link>
                    )
                }
            />
        );
    }

    return (
        <section aria-label={t("results.titleResults")} className="space-y-4">
            {header}

            <ul className={GRID_CLASS}>
                {users.map((user) => (
                    <li key={user._id}>
                        <DiscoverUserCard
                            user={user}
                            online={onlineIds.has(user._id)}
                            busy={busyId !== null}
                            starting={busyId === user._id}
                            friendship={
                                friendshipOverrides[user._id] ??
                                user.friendship ?? { status: "none" }
                            }
                            onFriendshipChange={onFriendshipChange}
                            onStartConversation={onStartConversation}
                        />
                    </li>
                ))}
            </ul>

            {error && (
                <div className="text-center">
                    <p role="alert" className="text-xs text-error">
                        {error}
                    </p>
                    <Button variant="ghost" size="sm" onClick={onRetryMore}>
                        {t("common:actions.retry")}
                    </Button>
                </div>
            )}

            <div ref={sentinelRef} aria-hidden="true" className="h-1" />

            {hasMore && !error && (
                <div className="text-center">
                    <button
                        type="button"
                        onClick={onLoadMore}
                        disabled={loadingMore}
                        aria-busy={loadingMore}
                        className={`inline-flex min-h-11 items-center rounded-xl border border-outline-variant px-4 text-xs font-medium text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60    ${FOCUS_RING}`}
                    >
                        {loadingMore
                            ? t("common:actions.loading")
                            : t("results.loadMore")}
                    </button>
                </div>
            )}

            {!hasMore && !loadingMore && (
                <p className="text-center text-xs text-on-surface-variant ">
                    {t("results.end")}
                </p>
            )}
        </section>
    );
}
