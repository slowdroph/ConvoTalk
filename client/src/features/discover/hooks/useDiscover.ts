import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCacheScope } from "../../../hooks/useCacheScope";
import {
    getCacheEntry,
    setCacheEntry,
    type CacheEntry,
} from "../../../lib/dataCache";
import type {
    DiscoverMode,
    DiscoverPage,
    DiscoverUser,
} from "../../../types";
import { getErrorMessage } from "../../../utils/errors";
import { getDiscoverUsers } from "../services/discoverApi";
import { toDiscoverQuery, type DiscoverFilterState } from "../utils";

function isAbortError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ERR_CANCELED"
    );
}

function mergeUsers(
    current: DiscoverUser[],
    incoming: DiscoverUser[],
): DiscoverUser[] {
    const seen = new Set(current.map((user) => user._id));
    return [...current, ...incoming.filter((user) => !seen.has(user._id))];
}

interface DiscoverCache {
    users: DiscoverUser[];
    mode: DiscoverMode;
    page: number;
    hasMore: boolean;
}

function discoverCacheKey(filters: DiscoverFilterState): string {
    return `discover:${JSON.stringify(toDiscoverQuery(filters, 1))}`;
}

export function useDiscover(filters: DiscoverFilterState) {
    const { t } = useTranslation("discover");
    const scope = useCacheScope();
    const cacheKey = discoverCacheKey(filters);
    const viewKey = `${scope}\u0000${cacheKey}`;
    const [initialCache] = useState<
        CacheEntry<DiscoverCache> | undefined
    >(() => getCacheEntry<DiscoverCache>(scope, cacheKey));
    const [users, setUsers] = useState<DiscoverUser[]>(
        () => initialCache?.data.users ?? [],
    );
    const [mode, setMode] = useState<DiscoverMode>(
        () => initialCache?.data.mode ?? "suggested",
    );
    const [page, setPage] = useState(() => initialCache?.data.page ?? 1);
    const [hasMore, setHasMore] = useState(
        () => initialCache?.data.hasMore ?? false,
    );
    const [loading, setLoading] = useState(!initialCache);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const requestIdRef = useRef(0);
    const abortRef = useRef<AbortController | null>(null);
    const displayKeyRef = useRef(viewKey);
    const loadedKeyRef = useRef<string | null>(initialCache ? viewKey : null);
    const firstPageInFlightRef = useRef(false);

    const applyPage = useCallback(
        (data: DiscoverPage, append: boolean) => {
            setUsers((prev) =>
                append ? mergeUsers(prev, data.users) : data.users,
            );
            setMode(data.mode);
            setPage(data.page);
            setHasMore(data.hasMore);
        },
        [],
    );

    const load = useCallback(
        async (targetPage = 1, append = false) => {
            const requestId = ++requestIdRef.current;
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            const cached = getCacheEntry<DiscoverCache>(scope, cacheKey);
            if (!append && displayKeyRef.current !== viewKey) {
                displayKeyRef.current = viewKey;
                if (cached) {
                    setUsers(cached.data.users);
                    setMode(cached.data.mode);
                    setPage(cached.data.page);
                    setHasMore(cached.data.hasMore);
                    loadedKeyRef.current = viewKey;
                } else {
                    setUsers([]);
                    setMode("suggested");
                    setPage(1);
                    setHasMore(false);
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
                const data = await getDiscoverUsers(
                    toDiscoverQuery(filters, targetPage),
                    controller.signal,
                );
                if (requestId !== requestIdRef.current) return;
                displayKeyRef.current = viewKey;
                loadedKeyRef.current = viewKey;
                applyPage(data, append);
            } catch (err) {
                if (requestId !== requestIdRef.current) return;
                if (isAbortError(err)) return;
                if (append) {
                    setError(getErrorMessage(err, t("errors.load")));
                } else if (!cached) {
                    loadedKeyRef.current = null;
                    setUsers([]);
                    setHasMore(false);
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
        [applyPage, cacheKey, filters, scope, t, viewKey],
    );

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load(1, false);
    }, [load]);

    useEffect(() => {
        if (loadedKeyRef.current !== viewKey) return;
        setCacheEntry<DiscoverCache>(scope, cacheKey, {
            users,
            mode,
            page,
            hasMore,
        });
    }, [users, mode, page, hasMore, scope, cacheKey, viewKey]);

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    const loadMore = useCallback(() => {
        if (
            !hasMore ||
            loading ||
            loadingMore ||
            firstPageInFlightRef.current
        ) {
            return;
        }
        void load(page + 1, true);
    }, [hasMore, load, loading, loadingMore, page]);

    const retry = useCallback(() => {
        void load(1, false);
    }, [load]);

    const retryLoadMore = useCallback(() => {
        void load(page + 1, true);
    }, [load, page]);

    return {
        users,
        mode,
        page,
        hasMore,
        loading,
        loadingMore,
        error,
        loadMore,
        retry,
        retryLoadMore,
    };
}
