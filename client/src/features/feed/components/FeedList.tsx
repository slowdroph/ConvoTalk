import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Post } from "../../../types";
import type { FeedFilter } from "../services/feedApi";
import PostCard from "./PostCard";
import PostSkeleton from "./PostSkeleton";
import Button from "../../../components/ui/Button";
import EmptyState from "../../../components/ui/EmptyState";
import ErrorState from "../../../components/ui/ErrorState";

const EMPTY_STATE_KEYS: Record<
    FeedFilter,
    { titleKey: string; descriptionKey: string }
> = {
    all: {
        titleKey: "list.emptyAllTitle",
        descriptionKey: "list.emptyAllDescription",
    },
    popular: {
        titleKey: "list.emptyPopularTitle",
        descriptionKey: "list.emptyPopularDescription",
    },
    media: {
        titleKey: "list.emptyMediaTitle",
        descriptionKey: "list.emptyMediaDescription",
    },
    mine: {
        titleKey: "list.emptyMineTitle",
        descriptionKey: "list.emptyMineDescription",
    },
    saved: {
        titleKey: "list.emptySavedTitle",
        descriptionKey: "list.emptySavedDescription",
    },
};

interface FeedListProps {
    posts: Post[];
    loading: boolean;
    loadingMore: boolean;
    hasMore: boolean;
    error: string | null;
    currentUserId?: string;
    wallOwnerId?: string | null;
    filter?: FeedFilter;
    query?: string;
    emptyState?: { title: string; description: string };
    endLabel?: string;
    onLoadMore: () => void;
    onRetry: () => void;
    onRetryMore: () => void;
    onLike: (post: Post) => Promise<void>;
    onSave: (post: Post) => Promise<void>;
    onVote: (post: Post, optionId: string | null) => Promise<void>;
    onDelete: (postId: string) => Promise<void>;
    onCommentCountChange?: (postId: string, commentCount: number) => void;
    onOpenAuthor: (author: NonNullable<Post["author"]>) => void;
}

export default function FeedList({
    posts,
    loading,
    loadingMore,
    hasMore,
    error,
    currentUserId,
    wallOwnerId,
    filter = "all",
    query = "",
    emptyState,
    endLabel,
    onLoadMore,
    onRetry,
    onRetryMore,
    onLike,
    onSave,
    onVote,
    onDelete,
    onCommentCountChange,
    onOpenAuthor,
}: FeedListProps) {
    const { t } = useTranslation("feed");
    const sentinelRef = useRef<HTMLDivElement>(null);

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
    }, [hasMore, loading, loadingMore, error, onLoadMore]);

    if (loading && posts.length === 0) {
        return (
            <div className="space-y-4">
                <PostSkeleton />
                <PostSkeleton />
                <PostSkeleton />
            </div>
        );
    }

    if (!loading && error && posts.length === 0) {
        return (
            <ErrorState
                message={error}
                action={
                    <Button variant="outline" size="sm" onClick={onRetry}>
                        {t("list.retry")}
                    </Button>
                }
            />
        );
    }

    if (!loading && posts.length === 0) {
        const trimmedQuery = query.trim();
        const empty = trimmedQuery
            ? {
                  title: t("list.emptySearchTitle"),
                  description: t("list.emptySearchDescription", {
                      query: trimmedQuery,
                  }),
              }
            : emptyState
              ? emptyState
              : {
                    title: t(EMPTY_STATE_KEYS[filter].titleKey),
                    description: t(EMPTY_STATE_KEYS[filter].descriptionKey),
                };
        return (
            <EmptyState
                title={empty.title}
                description={empty.description}
            />
        );
    }

    return (
        <div className="space-y-4">
            {posts.map((post) => (
                <PostCard
                    key={post._id}
                    post={post}
                    currentUserId={currentUserId}
                    wallOwnerId={wallOwnerId}
                    onLike={onLike}
                    onSave={onSave}
                    onVote={onVote}
                    onDelete={onDelete}
                    onCommentCountChange={onCommentCountChange}
                    onOpenAuthor={onOpenAuthor}
                />
            ))}

            <div ref={sentinelRef} aria-hidden="true" />

            {loadingMore && (
                <div className="flex justify-center py-4">
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary-border border-t-transparent" />
                </div>
            )}

            {error && posts.length > 0 && (
                <div className="flex flex-col items-center gap-2 py-2">
                    <p className="text-xs text-error ">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={onRetryMore}
                        className="text-xs font-medium text-primary hover:underline "
                    >
                        {t("list.retry")}
                    </button>
                </div>
            )}

            {!hasMore && !loadingMore && posts.length > 0 && (
                <p className="py-4 text-center text-xs text-on-surface-variant ">
                    {endLabel ?? t("list.end")}
                </p>
            )}
        </div>
    );
}
