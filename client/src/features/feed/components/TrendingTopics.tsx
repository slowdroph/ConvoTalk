import { useTranslation } from "react-i18next";
import { cardPaddingClasses, cardSurfaceClasses } from "../../../components/ui/cardStyles";
import type { TrendingTopic } from "../../../types";

interface TrendingTopicsProps {
    topics: TrendingTopic[];
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    onSelectTopic?: (tag: string) => void;
}

export default function TrendingTopics({
    topics,
    loading = false,
    error = null,
    onRetry,
    onSelectTopic,
}: TrendingTopicsProps) {
    const { t } = useTranslation("feed");
    return (
        <section
            aria-label={t("trending.aria")}
            className={`${cardSurfaceClasses} ${cardPaddingClasses} flex flex-col gap-4`}
        >
            <div className="flex items-center gap-2">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4 text-primary"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                    />
                </svg>
                <h2 className="text-sm font-bold tracking-wide text-on-surface ">
                    {t("trending.title")}
                </h2>
            </div>

            <div className="mt-3 space-y-2">
                {loading && topics.length === 0 && (
                    <>
                        {[0, 1, 2].map((index) => (
                            <div
                                key={index}
                                className="animate-pulse rounded-xl border border-outline-variant p-2 "
                            >
                                <div className="h-3 w-24 rounded bg-surface-container-highest " />
                                <div className="mt-2 h-2.5 w-32 rounded bg-surface-container-high " />
                            </div>
                        ))}
                    </>
                )}

                {!loading && error && (
                    <div className="rounded-xl border border-outline-variant p-3 text-center ">
                        <p className="text-xs text-error ">
                            {error}
                        </p>
                        {onRetry && (
                            <button
                                type="button"
                                onClick={onRetry}
                                className="mt-2 inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-primary hover:underline "
                            >
                                {t("trending.retry")}
                            </button>
                        )}
                    </div>
                )}

                {!loading && !error && topics.length === 0 && (
                    <p className="px-1 py-2 text-xs text-on-surface-variant ">
                        {t("trending.empty")}
                    </p>
                )}

                {topics.map((topic) => (
                    <button
                        key={topic.tag}
                        type="button"
                        onClick={() => onSelectTopic?.(topic.tag)}
                        aria-label={t("trending.searchTag", {
                            tag: topic.tag,
                        })}
                        className="min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low p-2 text-left transition-colors hover:border-primary-border hover:bg-primary-soft    "
                    >
                        <p className="truncate text-xs font-semibold text-on-surface ">
                            {topic.tag}
                        </p>
                        <p className="text-xs text-on-surface-variant ">
                            {t("trending.postCount", { count: topic.count })}
                        </p>
                    </button>
                ))}
            </div>
        </section>
    );
}
