import { useEffect, useMemo, useRef, useState } from "react";
import { primaryActionClasses } from "../components/ui/buttonStyles";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useSocket } from "../hooks/useSocket";
import { useFriendsContext } from "../hooks/useFriendsContext";
import { useToast } from "../contexts/ToastContext";
import { createDirectRoom } from "../services/rooms";
import { getErrorMessage } from "../utils/errors";
import Icon from "../components/ui/Icon";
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

const GRID_CLASS =
    "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 items-stretch";

export default function FriendsPage() {
    const { t } = useTranslation("friends");
    const navigate = useNavigate();
    const { socket, onlineUsers } = useSocket();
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

    const [lastSeenById, setLastSeenById] = useState<Record<string, string>>({});
    const onlineIdsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        onlineIdsRef.current = onlineIds;
    }, [onlineIds]);

    useEffect(() => {
        if (!socket) return;

        const handleOnlineUsers = (users: { userId: string }[]) => {
            const nextIds = new Set(users.map((user) => user.userId));
            const dropped = [...onlineIdsRef.current].filter(
                (id) => !nextIds.has(id),
            );
            onlineIdsRef.current = nextIds;
            if (dropped.length === 0) return;

            const timestamp = new Date().toISOString();
            setLastSeenById((current) => {
                const next = { ...current };
                for (const id of dropped) next[id] = timestamp;
                return next;
            });
        };

        const handleDisconnect = () => {
            onlineIdsRef.current = new Set();
        };

        socket.on("user_online", handleOnlineUsers);
        socket.on("disconnect", handleDisconnect);

        return () => {
            socket.off("user_online", handleOnlineUsers);
            socket.off("disconnect", handleDisconnect);
        };
    }, [socket]);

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
        onRetry: () => void | Promise<void>,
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
                                <div className="h-12 w-12 rounded-full bg-slate-200 dark:bg-noir-surface-alt" />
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
        if (error && empty) {
            return (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-noir-border dark:bg-noir-surface">
                    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={() => void onRetry()}
                        className={`mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-slate-100 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-noir-border dark:bg-noir-surface-alt dark:text-noir-text-bright dark:hover:bg-noir-border ${FOCUS_RING}`}
                    >
                        {t("common:actions.retry")}
                    </button>
                </div>
            );
        }
        if (empty) return emptyNode;
        return content;
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-noir-base">
            <main className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 pb-8 sm:px-6 lg:py-8">
                    <header className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-col gap-1">
                            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-noir-text-bright">
                                {t("title")}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-noir-text-muted">
                                {t("subtitle")}
                            </p>
                        </div>
                        <Link
                            to="/discover"
                            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-emerald-700 transition-colors hover:border-emerald-500/40 hover:bg-emerald-50 dark:border-noir-border dark:bg-noir-surface dark:text-emerald-400 dark:hover:border-emerald-800/60 dark:hover:bg-emerald-950/30 ${FOCUS_RING}`}
                        >
                            <Icon name="person_add" className="text-base" />
                            {t("header.findPeople")}
                        </Link>
                    </header>

                    <div className="w-full">
                        <div
                            role="tablist"
                            aria-label={t("tabs.label")}
                            className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-noir-border dark:bg-noir-surface"
                        >
                            {tabs.map((item) => (
                                <button
                                    key={item.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === item.key}
                                    onClick={() => setTab(item.key)}
                                    className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs font-medium transition-colors ${FOCUS_RING} ${
                                        tab === item.key
                                            ? primaryActionClasses
                                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-noir-text-muted dark:hover:bg-noir-surface-alt dark:hover:text-noir-text-bright"
                                    }`}
                                >
                                    {item.label}
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                                            tab === item.key
                                                ? "bg-on-primary/15 text-on-primary"
                                                : "bg-slate-100 text-slate-500 dark:bg-noir-surface-alt dark:text-noir-text-muted"
                                        }`}
                                    >
                                        {item.count}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {tab === "friends" && (
                        <div className="flex flex-col gap-4">
                            <label className="relative flex items-center">
                                <span className="sr-only">
                                    {t("search.label")}
                                </span>
                                <Icon
                                    name="search"
                                    className="pointer-events-none absolute left-4 text-lg text-slate-400 dark:text-noir-text-muted"
                                />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder={t("search.placeholder")}
                                    aria-label={t("search.label")}
                                    className={`min-h-11 w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-noir-border dark:bg-noir-surface dark:text-noir-text-bright dark:placeholder:text-noir-text-muted ${FOCUS_RING}`}
                                />
                            </label>
                            {renderState(
                                friendsQuery.loading && friendsQuery.friends.length === 0,
                                friendsQuery.error,
                                friendsQuery.retry,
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
                                                lastSeen={
                                                    lastSeenById[friend.user._id]
                                                }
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
                            {friendsQuery.error && friendsQuery.friends.length > 0 && (
                                <div className="flex flex-col items-center gap-2 py-2">
                                    <p
                                        role="alert"
                                        className="text-xs text-red-600 dark:text-red-400"
                                    >
                                        {friendsQuery.error}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={friendsQuery.loadMore}
                                        className={`text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 ${FOCUS_RING}`}
                                    >
                                        {t("common:actions.retry")}
                                    </button>
                                </div>
                            )}
                            {friendsQuery.nextCursor &&
                                !friendsQuery.error && (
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
                            incoming.reload,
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
                            outgoing.reload,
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

                    <aside
                        aria-label={t("discover.aria")}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-6 dark:border-noir-border-light dark:bg-noir-surface/60"
                    >
                        <div className="flex items-center gap-4">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-emerald-700 dark:border-noir-border dark:bg-noir-surface dark:text-emerald-400">
                                <Icon name="groups" className="text-xl" />
                            </div>
                            <div className="flex flex-col gap-0.5">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-noir-text-bright">
                                    {t("discover.title")}
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-noir-text-muted">
                                    {t("discover.description")}
                                </p>
                            </div>
                        </div>
                        <Link
                            to="/discover"
                            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-emerald-700 transition-colors hover:border-emerald-500/40 hover:bg-emerald-50 dark:border-noir-border dark:bg-noir-surface dark:text-emerald-400 dark:hover:border-emerald-800/60 dark:hover:bg-emerald-950/30 ${FOCUS_RING}`}
                        >
                            {t("discover.cta")}
                            <Icon name="arrow_forward" className="text-base" />
                        </Link>
                    </aside>
                </div>
            </main>
        </div>
    );
}