import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCacheScope } from "../../../hooks/useCacheScope";
import {
    getCacheEntry,
    setCacheEntry,
    type CacheEntry,
} from "../../../lib/dataCache";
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

interface FriendsCache {
    friends: FriendPayload[];
    nextCursor: string | null;
}

export function useFriends(search: string) {
    const { t } = useTranslation("friends");
    const scope = useCacheScope();
    const trimmedSearch = search.trim();
    const cacheKey = `friends:${trimmedSearch}`;
    const viewKey = `${scope}\u0000${cacheKey}`;
    const [initialCache] = useState<CacheEntry<FriendsCache> | undefined>(
        () => getCacheEntry<FriendsCache>(scope, cacheKey),
    );
    const [friends, setFriends] = useState<FriendPayload[]>(
        () => initialCache?.data.friends ?? [],
    );
    const [nextCursor, setNextCursor] = useState<string | null>(
        () => initialCache?.data.nextCursor ?? null,
    );
    const [loading, setLoading] = useState(!initialCache);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const requestIdRef = useRef(0);
    const abortRef = useRef<AbortController | null>(null);
    const displayKeyRef = useRef(viewKey);
    const loadedKeyRef = useRef<string | null>(initialCache ? viewKey : null);
    const firstPageInFlightRef = useRef(false);
    const nextCursorRef = useRef(nextCursor);
    useEffect(() => {
        nextCursorRef.current = nextCursor;
    }, [nextCursor]);

    const load = useCallback(
        async (append: boolean) => {
            const requestId = ++requestIdRef.current;
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            const cached = getCacheEntry<FriendsCache>(scope, cacheKey);
            if (!append && displayKeyRef.current !== viewKey) {
                displayKeyRef.current = viewKey;
                if (cached) {
                    setFriends(cached.data.friends);
                    setNextCursor(cached.data.nextCursor);
                    loadedKeyRef.current = viewKey;
                } else {
                    setFriends([]);
                    setNextCursor(null);
                    loadedKeyRef.current = null;
                }
            } else if (!append && cached) {
                loadedKeyRef.current = viewKey;
            }

            setError(null);
            if (append) {
                setLoadingMore(true);
            } else {
                firstPageInFlightRef.current = true;
                setLoading(!cached);
                setLoadingMore(false);
            }

            try {
                const cursor = append ? parseCursor(nextCursorRef.current) : {};
                const data = await getFriends(
                    { q: trimmedSearch || undefined, limit: 20, ...cursor },
                    controller.signal,
                );
                if (requestId !== requestIdRef.current) return;
                displayKeyRef.current = viewKey;
                loadedKeyRef.current = viewKey;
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
                if (append || !cached) {
                    setError(getErrorMessage(err, t("errors.load")));
                }
            } finally {
                if (requestId === requestIdRef.current) {
                    if (!append) firstPageInFlightRef.current = false;
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [cacheKey, scope, t, trimmedSearch, viewKey],
    );

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load(false);
    }, [load]);

    useEffect(() => {
        if (loadedKeyRef.current !== viewKey) return;
        setCacheEntry<FriendsCache>(scope, cacheKey, { friends, nextCursor });
    }, [friends, nextCursor, scope, cacheKey, viewKey]);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    const loadMore = useCallback(() => {
        if (
            !nextCursor ||
            loading ||
            loadingMore ||
            firstPageInFlightRef.current
        ) {
            return;
        }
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
