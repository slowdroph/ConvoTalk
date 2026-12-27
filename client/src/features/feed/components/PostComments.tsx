import { useState } from "react";
import { primaryActionClasses } from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../contexts/ToastContext";
import { getErrorMessage } from "../../../utils/errors";
import type { Comment } from "../../../types";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import CommentItem from "./CommentItem";
import { usePostComments } from "../hooks/usePostComments";

const MAX_CONTENT = 500;

interface PostCommentsProps {
    postId: string;
    postAuthorId?: string;
    currentUserId?: string;
    onCommentCountChange?: (commentCount: number) => void;
    onOpenAuthor: (author: NonNullable<Comment["author"]>) => void;
}

export default function PostComments({
    postId,
    postAuthorId,
    currentUserId,
    onCommentCountChange,
    onOpenAuthor,
}: PostCommentsProps) {
    const { t } = useTranslation("feed");
    const { showToast } = useToast();
    const {
        comments,
        loading,
        loadingMore,
        error,
        hasMore,
        load,
        loadMore,
        retryLoadMore,
        addComment,
        removeComment,
    } = usePostComments(postId, true);

    const [content, setContent] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<Comment | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const trimmed = content.trim();
        if (!trimmed || submitting) return;

        setSubmitting(true);
        try {
            const count = await addComment(trimmed);
            setContent("");
            onCommentCountChange?.(count);
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("comments.submitError")),
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!pendingDelete) return;

        setDeleting(true);
        try {
            const count = await removeComment(pendingDelete._id);
            onCommentCountChange?.(count);
            setPendingDelete(null);
            showToast({ type: "success", message: t("comments.deleted") });
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(
                    err,
                    t("comments.deleteError"),
                ),
            });
        } finally {
            setDeleting(false);
        }
    };

    const canDelete = (comment: Comment) =>
        Boolean(currentUserId) &&
        (comment.author?._id === currentUserId ||
            postAuthorId === currentUserId);

    return (
        <section
            aria-label={t("comments.aria")}
            className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-noir-border/70 dark:bg-noir-surface-alt/20 sm:px-5"
        >
            <form onSubmit={handleSubmit} className="flex items-start gap-2">
                <textarea
                    value={content}
                    onChange={(event) =>
                        setContent(event.target.value.slice(0, MAX_CONTENT))
                    }
                    rows={2}
                    maxLength={MAX_CONTENT}
                    placeholder={t("comments.placeholder")}
                    aria-label={t("comments.writeAria")}
                    className="min-h-[44px] w-full resize-none rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                />
                <button
                    type="submit"
                    disabled={!content.trim() || submitting}
                    className={`min-h-[44px] shrink-0 rounded-xl px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                >
                    {submitting ? "..." : t("comments.send")}
                </button>
            </form>

            {loading && comments.length === 0 && (
                <div className="flex justify-center py-4">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                </div>
            )}

            {!loading && error && comments.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-3 text-center">
                    <p className="text-xs text-red-600 dark:text-red-400">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={() => void load()}
                        className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        {t("comments.retry")}
                    </button>
                </div>
            )}

            {!loading && !error && comments.length === 0 && (
                <p className="py-3 text-center text-xs text-slate-500 dark:text-noir-text-muted">
                    {t("comments.empty")}
                </p>
            )}

            {comments.length > 0 && (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-noir-border/50">
                    {comments.map((comment) => (
                        <CommentItem
                            key={comment._id}
                            comment={comment}
                            canDelete={canDelete(comment)}
                            onDelete={setPendingDelete}
                            onOpenAuthor={onOpenAuthor}
                        />
                    ))}
                </ul>
            )}

            {hasMore && (
                <div className="flex justify-center pt-2">
                    <button
                        type="button"
                        onClick={() => void loadMore()}
                        disabled={loadingMore}
                        className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-emerald-700 hover:underline disabled:opacity-60 dark:text-emerald-400"
                    >
                        {loadingMore
                            ? t("comments.loading")
                            : t("comments.loadMore")}
                    </button>
                </div>
            )}

            {error && comments.length > 0 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                    <p className="text-xs text-red-600 dark:text-red-400">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={retryLoadMore}
                        className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                        {t("comments.retry")}
                    </button>
                </div>
            )}

            <ConfirmDialog
                isOpen={Boolean(pendingDelete)}
                title={t("comments.deleteTitle")}
                message={t("comments.deleteMessage")}
                confirmLabel={
                    deleting ? t("comments.deleting") : t("comments.deleteConfirm")
                }
                danger
                onConfirm={handleConfirmDelete}
                onCancel={() => setPendingDelete(null)}
            />
        </section>
    );
}
