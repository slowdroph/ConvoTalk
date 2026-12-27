import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DiscoverMode, GroupSort, PublicGroup } from "../../../types";
import Select from "../../../components/ui/Select";
import { FOCUS_RING } from "../../discover/utils";
import PublicGroupCard from "./PublicGroupCard";

interface PublicGroupResultsProps {
    groups: PublicGroup[];
    mode: DiscoverMode;
    loading: boolean;
    loadingMore: boolean;
    error: string | null;
    hasMore: boolean;
    hasFilters: boolean;
    sort: GroupSort;
    joiningId: string | null;
    onSortChange: (sort: GroupSort) => void;
    onPreview: (group: PublicGroup) => void;
    onJoin: (group: PublicGroup) => void;
    onLoadMore: () => void;
    onRetry: () => void;
    onRetryMore: () => void;
    onClearFilters: () => void;
}

const SORT_OPTIONS: Array<{ value: GroupSort; labelKey: string }> = [
    { value: "active", labelKey: "groups.sort.active" },
    { value: "popular", labelKey: "groups.sort.popular" },
    { value: "new", labelKey: "groups.sort.new" },
    { value: "name", labelKey: "groups.sort.name" },
];

const GRID_CLASS = "grid grid-cols-1 gap-4 md:grid-cols-2";

function CardSkeleton() {
    return (
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-noir-border dark:bg-noir-surface">
            <div className="flex items-start gap-3.5">
                <div className="h-12 w-12 rounded-full bg-slate-200 dark:bg-noir-surface-alt" />
                <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-28 rounded bg-slate-200 dark:bg-noir-surface-alt" />
                    <div className="h-2.5 w-20 rounded bg-slate-100 dark:bg-noir-surface-alt/70" />
                </div>
            </div>
            <div className="mt-4 h-2.5 w-full rounded bg-slate-100 dark:bg-noir-surface-alt/70" />
            <div className="mt-2 h-2.5 w-3/4 rounded bg-slate-100 dark:bg-noir-surface-alt/70" />
            <div className="mt-4 h-9 w-full rounded-xl bg-slate-100 dark:bg-noir-surface-alt/70" />
        </div>
    );
}

export default function PublicGroupResults({
    groups,
    mode,
    loading,
    loadingMore,
    error,
    hasMore,
    hasFilters,
    sort,
    joiningId,
    onSortChange,
    onPreview,
    onJoin,
    onLoadMore,
    onRetry,
    onRetryMore,
    onClearFilters,
}: PublicGroupResultsProps) {
    const { t } = useTranslation("discover");
    const sentinelRef = useRef<HTMLDivElement>(null);
    const [hasShownResults, setHasShownResults] = useState(false);

    useEffect(() => {
        if (groups.length > 0 && !hasShownResults) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setHasShownResults(true);
        }
    }, [groups.length, hasShownResults]);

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
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-noir-text-bright">
                {mode === "suggested"
                    ? t("groups.results.titleSuggested")
                    : t("groups.results.titleResults")}
            </h2>
            <div className="flex items-center gap-3">
                <span
                    aria-live="polite"
                    className="font-mono text-[11px] text-slate-500 dark:text-noir-text-muted"
                >
                    {t("groups.results.count", { count: groups.length })}
                </span>
                <label htmlFor="groups-sort" className="sr-only">
                    {t("filters.sort")}
                </label>
                <Select
                    id="groups-sort"
                    ariaLabel={t("filters.sort")}
                    fullWidth={false}
                    className="min-h-11"
                    value={sort}
                    onChange={(value) => onSortChange(value as GroupSort)}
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
            aria-label={t("groups.results.loading")}
        >
            <div className={GRID_CLASS}>
                {Array.from({ length: 6 }).map((_, index) => (
                    <CardSkeleton key={index} />
                ))}
            </div>
        </div>
    );

    if (loading && groups.length === 0) {
        if (!hasShownResults) return loadingState;
        return (
            <section
                aria-label={t("groups.results.titleResults")}
                className="space-y-4"
            >
                {header}
                {loadingState}
            </section>
        );
    }

    if (!loading && error && groups.length === 0) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                <p
                    role="alert"
                    className="text-sm text-red-600 dark:text-red-400"
                >
                    {error}
                </p>
                <button
                    type="button"
                    onClick={onRetry}
                    className={`mt-3 inline-flex min-h-11 items-center rounded-xl border border-emerald-700/30 bg-emerald-50 px-4 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400 ${FOCUS_RING}`}
                >
                    {t("common:actions.retry")}
                </button>
            </div>
        );
    }

    if (!loading && groups.length === 0) {
        const suggested = mode === "suggested";
        return (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-noir-text-bright">
                    {suggested
                        ? t("groups.results.emptySuggestedTitle")
                        : t("groups.results.emptyTitle")}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-noir-text-muted">
                    {suggested
                        ? t("groups.results.emptySuggestedDescription")
                        : t("groups.results.emptyDescription")}
                </p>
                {hasFilters && (
                    <button
                        type="button"
                        onClick={onClearFilters}
                        className={`mt-2 inline-flex min-h-11 items-center px-2 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 ${FOCUS_RING}`}
                    >
                        {t("results.clearFilters")}
                    </button>
                )}
            </div>
        );
    }

    return (
        <section
            aria-label={t("groups.results.titleResults")}
            className="space-y-4"
        >
            {header}

            <ul className={GRID_CLASS}>
                {groups.map((group) => (
                    <li key={group._id}>
                        <PublicGroupCard
                            group={group}
                            joining={joiningId === group._id}
                            busy={joiningId !== null}
                            onPreview={onPreview}
                            onJoin={onJoin}
                        />
                    </li>
                ))}
            </ul>

            {error && (
                <div className="text-center">
                    <p
                        role="alert"
                        className="text-xs text-red-600 dark:text-red-400"
                    >
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={onRetryMore}
                        className={`mt-1 inline-flex min-h-11 items-center px-2 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 ${FOCUS_RING}`}
                    >
                        {t("common:actions.retry")}
                    </button>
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
                        className={`inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt ${FOCUS_RING}`}
                    >
                        {loadingMore
                            ? t("common:actions.loading")
                            : t("groups.results.loadMore")}
                    </button>
                </div>
            )}

            {!hasMore && !loadingMore && (
                <p className="text-center text-[11px] text-slate-400 dark:text-noir-text-muted">
                    {t("groups.results.end")}
                </p>
            )}
        </section>
    );
}
