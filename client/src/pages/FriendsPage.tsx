import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../hooks/useSocket";
import { useFriendsContext } from "../hooks/useFriendsContext";
import { useToast } from "../contexts/ToastContext";
import { createDirectRoom } from "../services/rooms";
import { getErrorMessage } from "../utils/errors";
import {
    acceptFriendRequest,
    cancelFriendRequest,
    rejectFriendRequest,
    removeFriend,
} from "../services/friends";
import FriendCard from "../features/friends/components/FriendCard";
import FriendRequestCard from "../features/friends/components/FriendRequestCard";
import { useFriends } from "../features/friends/hooks/useFriends";
import { useFriendRequests } from "../features/friends/hooks/useFriendRequests";
import { useFriendActions } from "../features/friends/hooks/useFriendActions";
import type { FriendPayload, FriendRequest } from "../types";

type Tab = "incoming" | "outgoing" | "friends";

const FOCUS_RING =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-noir-surface";

const GRID_CLASS = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3";

export default function FriendsPage() {
    const { t } = useTranslation("friends");
    const navigate = useNavigate();
    const { onlineUsers } = useSocket();
    const { showToast } = useToast();

    const [tab, setTab] = useState<Tab>("friends");
    const [search, setSearch] = useState("");

    const friendsQuery = useFriends(search);
    const incoming = useFriendRequests("incoming");
    const outgoing = useFriendRequests("outgoing");
    const { version } = useFriendsContext();
    const firstVersionRef = useRef(true);

    useEffect(() => {
        if (firstVersionRef.current) {
            firstVersionRef.current = false;
            return;
        }
        void friendsQuery.retry();
        void incoming.reload();
        void outgoing.reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [version]);

    const onlineIds = useMemo(
        () => new Set(onlineUsers.map((user) => user.userId)),
        [onlineUsers],
    );

    const refreshAll = useMemo(
        () => () => {
            void friendsQuery.retry();
            void incoming.reload();
            void outgoing.reload();
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [friendsQuery.retry, incoming.reload, outgoing.reload],
    );

    const { busyId, run } = useFriendActions(refreshAll);

    const handleStartConversation = async (friend: FriendPayload) => {
        try {
            const room = await createDirectRoom(friend.user._id);
            navigate(`/chat/${room._id}`);
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("errors.startChat")),
            });
        }
    };

    const handleAccept = (request: FriendRequest) =>
        void run(
            request.requestId,
            () => acceptFriendRequest(request.requestId),
            "toasts.accepted",
        );

    const handleReject = (request: FriendRequest) =>
        void run(
            request.requestId,
            () => rejectFriendRequest(request.requestId),
            "toasts.rejected",
        );

    const handleCancel = (request: FriendRequest) =>
        void run(
            request.requestId,
            () => cancelFriendRequest(request.requestId),
            "toasts.cancelled",
        );

    const handleRemove = (friend: FriendPayload) =>
        void run(
            friend.user._id,
            () => removeFriend(friend.user._id),
            "toasts.removed",
        );

    const tabs: Array<{ key: Tab; label: string; count: number }> = [
        { key: "friends", label: t("tabs.friends"), count: friendsQuery.friends.length },
        { key: "incoming", label: t("tabs.incoming"), count: incoming.requests.length },
        { key: "outgoing", label: t("tabs.outgoing"), count: outgoing.requests.length },
    ];

    const renderState = (
        loading: boolean,
        error: string | null,
        empty: boolean,
        emptyNode: ReactNode,
        content: ReactNode,
    ) => {
        if (loading) {
            return (
                <div
                    role="status"
                    aria-live="polite"
                    aria-label={t("errors.loading")}
                    className={GRID_CLASS}
                >
                    {Array.from({ length: 3 }).map((_, index) => (
                        <div
                            key={index}
                            className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4 dark:border-noir-border dark:bg-noir-surface"
                        >
                            <div className="flex items-start gap-3">
                                <div className="h-20 w-20 rounded-full bg-slate-200 dark:bg-noir-surface-alt" />
                                <div className="flex-1 space-y-2 pt-1">
                                    <div className="h-3 w-28 rounded bg-slate-200 dark:bg-noir-surface-alt" />
                                    <div className="h-2.5 w-20 rounded bg-slate-100 dark:bg-noir-surface-alt/70" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            );
        }
        if (error) {
            return (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                        {error}
                    </p>
                </div>
            );
        }
        if (empty) return emptyNode;
        return content;
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-noir-base">
            <main className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-8 sm:px-6">
                    <header className="mb-5">
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-noir-text-bright">
                            {t("title")}
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-noir-text-muted">
                            {t("subtitle")}
                        </p>
                    </header>

                    <div
                        role="tablist"
                        aria-label={t("tabs.label")}
                        className="mb-5 flex flex-wrap gap-2"
                    >
                        {tabs.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                role="tab"
                                aria-selected={tab === item.key}
                                onClick={() => setTab(item.key)}
                                className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors ${FOCUS_RING} ${
                                    tab === item.key
                                        ? "border-emerald-700/30 bg-emerald-50 text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400"
                                        : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt"
                                }`}
                            >
                                {item.label}
                                <span className="font-mono text-[11px] text-slate-500 dark:text-noir-text-muted">
                                    {item.count}
                                </span>
                            </button>
                        ))}
                    </div>

                    {tab === "friends" && (
                        <div className="space-y-4">
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder={t("search.placeholder")}
                                aria-label={t("search.label")}
                                className={`min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 dark:border-noir-border dark:bg-noir-surface dark:text-noir-text-bright ${FOCUS_RING}`}
                            />
                            {renderState(
                                friendsQuery.loading && friendsQuery.friends.length === 0,
                                friendsQuery.error,
                                friendsQuery.friends.length === 0,
                                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                                    <p className="text-sm text-slate-500 dark:text-noir-text-muted">
                                        {t("empty.friends")}
                                    </p>
                                </div>,
                                <ul className={GRID_CLASS}>
                                    {friendsQuery.friends.map((friend) => (
                                        <li key={friend.user._id}>
                                            <FriendCard
                                                friend={friend}
                                                online={onlineIds.has(friend.user._id)}
                                                busy={busyId !== null}
                                                onStartConversation={(f) =>
                                                    void handleStartConversation(f)
                                                }
                                                onRemove={handleRemove}
                                            />
                                        </li>
                                    ))}
                                </ul>,
                            )}
                            {friendsQuery.nextCursor && !friendsQuery.error && (
                                <div className="text-center">
                                    <button
                                        type="button"
                                        onClick={friendsQuery.loadMore}
                                        disabled={friendsQuery.loadingMore}
                                        className={`inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt ${FOCUS_RING}`}
                                    >
                                        {friendsQuery.loadingMore
                                            ? t("errors.loading")
                                            : t("actions.loadMore")}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {tab === "incoming" &&
                        renderState(
                            incoming.loading,
                            incoming.error,
                            incoming.requests.length === 0,
                            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                                <p className="text-sm text-slate-500 dark:text-noir-text-muted">
                                    {t("empty.incoming")}
                                </p>
                            </div>,
                            <ul className={GRID_CLASS}>
                                {incoming.requests.map((request) => (
                                    <li key={request.requestId}>
                                        <FriendRequestCard
                                            request={request}
                                            busy={busyId !== null}
                                            onAccept={handleAccept}
                                            onReject={handleReject}
                                            onCancel={handleCancel}
                                        />
                                    </li>
                                ))}
                            </ul>,
                        )}

                    {tab === "outgoing" &&
                        renderState(
                            outgoing.loading,
                            outgoing.error,
                            outgoing.requests.length === 0,
                            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                                <p className="text-sm text-slate-500 dark:text-noir-text-muted">
                                    {t("empty.outgoing")}
                                </p>
                            </div>,
                            <ul className={GRID_CLASS}>
                                {outgoing.requests.map((request) => (
                                    <li key={request.requestId}>
                                        <FriendRequestCard
                                            request={request}
                                            busy={busyId !== null}
                                            onAccept={handleAccept}
                                            onReject={handleReject}
                                            onCancel={handleCancel}
                                        />
                                    </li>
                                ))}
                            </ul>,
                        )}
                </div>
            </main>
        </div>
    );
}