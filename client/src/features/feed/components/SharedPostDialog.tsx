import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSocket } from "../../../hooks/useSocket";
import { getErrorMessage } from "../../../utils/errors";
import Modal from "../../../components/ui/Modal";
import { focusRingClasses } from "../../../components/ui/buttonStyles";
import type {
    CommentCreatedEvent,
    CommentDeletedEvent,
    Post,
    PostPollEvent,
    PostSavedEvent,
} from "../../../types";
import PostCard from "./PostCard";
import {
    getPost,
    likePost,
    savePost,
    unlikePost,
    unsavePost,
    unvotePoll,
    votePoll,
} from "../services/feedApi";

interface SharedPostDialogProps {
    postId: string | null;
    currentUserId?: string;
    onClose: () => void;
    onOpenAuthor: (author: NonNullable<Post["author"]>) => void;
    onCommentCountChange?: (postId: string, commentCount: number) => void;
}

export default function SharedPostDialog({
    postId,
    currentUserId,
    onClose,
    onOpenAuthor,
    onCommentCountChange,
}: SharedPostDialogProps) {
    const { t } = useTranslation("feed");
    const [post, setPost] = useState<Post | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const requestIdRef = useRef(0);
    const titleId = useId();
    const [prevPostId, setPrevPostId] = useState<string | null>(null);
    const { socket, connected } = useSocket();

    if (prevPostId !== postId) {
        setPrevPostId(postId);
        setPost(null);
        setError(null);
        setLoading(Boolean(postId));
    }

    useEffect(() => {
        if (!postId) return;

        const requestId = ++requestIdRef.current;

        getPost(postId)
            .then((data) => {
                if (requestId !== requestIdRef.current) return;
                setPost(data);
            })
            .catch((err: unknown) => {
                if (requestId !== requestIdRef.current) return;
                setError(
                    getErrorMessage(err, t("shared.loadError")),
                );
            })
            .finally(() => {
                if (requestId === requestIdRef.current) {
                    setLoading(false);
                }
            });
    }, [postId, t]);

    useEffect(() => {
        if (!socket || !connected || !postId) return;

        const handleCommentCount = (
            event: CommentCreatedEvent | CommentDeletedEvent,
        ) => {
            if (event.postId !== postId) return;
            onCommentCountChange?.(event.postId, event.commentCount);
        };

        const handleSaved = (event: PostSavedEvent) => {
            if (event.postId !== postId || event.userId !== currentUserId) {
                return;
            }
            setPost((prev) =>
                prev && prev._id === event.postId
                    ? { ...prev, savedByMe: event.saved }
                    : prev,
            );
        };

        const handlePoll = (event: PostPollEvent) => {
            if (event.postId !== postId) return;
            setPost((prev) => {
                if (!prev || prev._id !== event.postId || !prev.poll) {
                    return prev;
                }
                return {
                    ...prev,
                    poll: {
                        options: event.options,
                        totalVotes: event.totalVotes,
                        myVoteOptionId:
                            event.userId === currentUserId
                                ? event.optionId
                                : prev.poll.myVoteOptionId,
                    },
                };
            });
        };

        socket.on("comment:created", handleCommentCount);
        socket.on("comment:deleted", handleCommentCount);
        socket.on("post:saved", handleSaved);
        socket.on("post:unsaved", handleSaved);
        socket.on("post:poll", handlePoll);

        return () => {
            socket.off("comment:created", handleCommentCount);
            socket.off("comment:deleted", handleCommentCount);
            socket.off("post:saved", handleSaved);
            socket.off("post:unsaved", handleSaved);
            socket.off("post:poll", handlePoll);
        };
    }, [socket, connected, postId, currentUserId, onCommentCountChange]);

    if (!postId) return null;

    const handleLike = async (target: Post) => {
        const result = target.likedByMe
            ? await unlikePost(target._id)
            : await likePost(target._id);

        setPost((prev) =>
            prev && prev._id === target._id
                ? {
                      ...prev,
                      likeCount: result.likeCount,
                      likedByMe: result.liked,
                  }
                : prev,
        );
    };

    const handleSave = async (target: Post) => {
        const result = target.savedByMe
            ? await unsavePost(target._id)
            : await savePost(target._id);

        setPost((prev) =>
            prev && prev._id === target._id
                ? { ...prev, savedByMe: result.saved }
                : prev,
        );
    };

    const handleVote = async (target: Post, optionId: string | null) => {
        const result = optionId
            ? await votePoll(target._id, optionId)
            : await unvotePoll(target._id);

        setPost((prev) =>
            prev && prev._id === target._id
                ? { ...prev, poll: result.poll }
                : prev,
        );
    };

    return (
        <Modal
            open={Boolean(postId)}
            onClose={onClose}
            labelledBy={titleId}
            zClassName="z-[60]"
            overlayClassName="bg-black/80"
            panelClassName="w-full max-w-xl"
        >
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
                <h2
                    id={titleId}
                    className="text-sm font-semibold text-slate-50"
                >
                    {t("shared.title")}
                </h2>
                <button
                    type="button"
                    data-autofocus="true"
                    onClick={onClose}
                    aria-label={t("shared.closeAria")}
                    className={`rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white ${focusRingClasses}`}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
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

            {loading && (
                <div className="flex items-center justify-center rounded-2xl border border-outline-variant bg-surface-container-lowest p-10">
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
            )}

            {!loading && error && (
                <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-8 text-center">
                    <p className="text-sm text-red-600 dark:text-red-400">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`mt-3 rounded-lg border border-outline-variant px-4 py-2 text-sm text-on-surface transition-colors hover:bg-surface-container ${focusRingClasses}`}
                    >
                        {t("shared.close")}
                    </button>
                </div>
            )}

            {!loading && !error && post && (
                <PostCard
                    post={post}
                    currentUserId={currentUserId}
                    onLike={handleLike}
                    onSave={handleSave}
                    onVote={handleVote}
                    onCommentCountChange={onCommentCountChange}
                    onOpenAuthor={onOpenAuthor}
                />
            )}
        </Modal>
    );
}
