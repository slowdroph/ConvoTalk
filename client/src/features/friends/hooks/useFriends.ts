import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FriendPayload } from "../../../types";
import { getErrorMessage } from "../../../utils/errors";
import { getFriends } from "../../../services/friends";

function isAbortError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ERR_CANCELED"
    );
}

function parseCursor(cursor: string | null): {
    before?: string;
    beforeId?: string;
} {
    if (!cursor) return {};
    const [before, beforeId] = cursor.split("|");
    if (!before || !beforeId) return {};
    return { before, beforeId };
}

export function useFriends(search: string) {
    const { t } = useTranslation("friends");
    const [friends, setFriends] = useState<FriendPayload[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const requestIdRef = useRef(0);
    const abortRef = useRef<AbortController | null>(null);

    const load = useCallback(
        async (append: boolean) => {
            const requestId = ++requestIdRef.current;
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            setError(null);
            if (append) setLoadingMore(true);
            else setLoading(true);

            try {
                const cursor = append ? parseCursor(nextCursor) : {};
                const data = await getFriends(
                    { q: search.trim() || undefined, limit: 20, ...cursor },
                    controller.signal,
                );
                if (requestId !== requestIdRef.current) return;
                setFriends((prev) => {
                    if (!append) return data.friends;
                    const seen = new Set(prev.map((f) => f.user._id));
                    return [
                        ...prev,
                        ...data.friends.filter((f) => !seen.has(f.user._id)),
                    ];
                });
                setNextCursor(data.nextCursor);
            } catch (err) {
                if (requestId !== requestIdRef.current) return;
                if (isAbortError(err)) return;
                setError(getErrorMessage(err, t("errors.load")));
            } finally {
                if (requestId === requestIdRef.current) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [nextCursor, search, t],
    );

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    const loadMore = useCallback(() => {
        if (!nextCursor || loading || loadingMore) return;
        void load(true);
    }, [load, loading, loadingMore, nextCursor]);

    const retry = useCallback(() => {
        void load(false);
    }, [load]);

    return {
        friends,
        nextCursor,
        loading,
        loadingMore,
        error,
        loadMore,
        retry,
    };
}