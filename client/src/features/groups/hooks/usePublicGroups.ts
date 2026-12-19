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
    PublicGroup,
    PublicGroupsPage,
} from "../../../types";
import { getErrorMessage } from "../../../utils/errors";
import { getPublicGroups } from "../services/groupsApi";
import { toPublicGroupsQuery, type GroupFilterState } from "../utils";

function isAbortError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ERR_CANCELED"
    );
}

function mergeGroups(
    current: PublicGroup[],
    incoming: PublicGroup[],
): PublicGroup[] {
    const seen = new Set(current.map((group) => group._id));
    return [...current, ...incoming.filter((group) => !seen.has(group._id))];
}

interface GroupsCache {
    groups: PublicGroup[];
    mode: DiscoverMode;
    page: number;
    hasMore: boolean;
}

function groupsCacheKey(filters: GroupFilterState): string {
    return `groups:${JSON.stringify(toPublicGroupsQuery(filters, 1))}`;
}

export function usePublicGroups(filters: GroupFilterState) {
    const { t } = useTranslation("discover");
    const scope = useCacheScope();
    const cacheKey = groupsCacheKey(filters);
    const viewKey = `${scope}\u0000${cacheKey}`;
    const [initialCache] = useState<CacheEntry<GroupsCache> | undefined>(() =>
        getCacheEntry<GroupsCache>(scope, cacheKey),
    );
    const [groups, setGroups] = useState<PublicGroup[]>(
        () => initialCache?.data.groups ?? [],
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
        (data: PublicGroupsPage, append: boolean) => {
            setGroups((prev) =>
                append ? mergeGroups(prev, data.groups) : data.groups,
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

            const cached = getCacheEntry<GroupsCache>(scope, cacheKey);
            if (!append && displayKeyRef.current !== viewKey) {
                displayKeyRef.current = viewKey;
                if (cached) {
                    setGroups(cached.data.groups);
                    setMode(cached.data.mode);
                    setPage(cached.data.page);
                    setHasMore(cached.data.hasMore);
                    loadedKeyRef.current = viewKey;
                } else {
                    setGroups([]);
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
                const data = await getPublicGroups(
                    toPublicGroupsQuery(filters, targetPage),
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
                    setError(getErrorMessage(err, t("groups.errors.load")));
                } else if (!cached) {
                    loadedKeyRef.current = null;
                    setGroups([]);
                    setHasMore(false);
                    setError(getErrorMessage(err, t("groups.errors.load")));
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
        setCacheEntry<GroupsCache>(scope, cacheKey, {
            groups,
            mode,
            page,
            hasMore,
        });
    }, [groups, mode, page, hasMore, scope, cacheKey, viewKey]);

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
        groups,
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
