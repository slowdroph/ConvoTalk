import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCacheScope } from "../../../hooks/useCacheScope";
import {
    getCacheEntry,
    setCacheEntry,
    type CacheEntry,
} from "../../../lib/dataCache";
import type { FriendRequest } from "../../../types";
import { getErrorMessage } from "../../../utils/errors";
import { getFriendRequests } from "../../../services/friends";

function isAbortError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ERR_CANCELED"
    );
}

export function useFriendRequests(direction: "incoming" | "outgoing") {
    const { t } = useTranslation("friends");
    const scope = useCacheScope();
    const cacheKey = `friend-requests:${direction}`;
    const viewKey = `${scope}\u0000${cacheKey}`;
    const [initialCache] = useState<CacheEntry<FriendRequest[]> | undefined>(
        () => getCacheEntry<FriendRequest[]>(scope, cacheKey),
    );
    const [requests, setRequests] = useState<FriendRequest[]>(
        () => initialCache?.data ?? [],
    );
    const [loading, setLoading] = useState(!initialCache);
    const [error, setError] = useState<string | null>(null);

    const requestIdRef = useRef(0);
    const abortRef = useRef<AbortController | null>(null);
    const displayKeyRef = useRef(viewKey);
    const loadedKeyRef = useRef<string | null>(initialCache ? viewKey : null);

    const load = useCallback(async () => {
        const requestId = ++requestIdRef.current;
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const cached = getCacheEntry<FriendRequest[]>(scope, cacheKey);
        if (displayKeyRef.current !== viewKey) {
            displayKeyRef.current = viewKey;
            if (cached) {
                setRequests(cached.data);
                loadedKeyRef.current = viewKey;
            } else {
                setRequests([]);
                loadedKeyRef.current = null;
            }
        } else if (cached) {
            loadedKeyRef.current = viewKey;
        }

        setError(null);
        setLoading(!cached);

        try {
            const data = await getFriendRequests(
                direction,
                controller.signal,
            );
            if (requestId !== requestIdRef.current) return;
            displayKeyRef.current = viewKey;
            loadedKeyRef.current = viewKey;
            setRequests(data.requests);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;
            if (isAbortError(err)) return;
            if (!cached) {
                setError(getErrorMessage(err, t("errors.load")));
            }
        } finally {
            if (requestId === requestIdRef.current) setLoading(false);
        }
    }, [cacheKey, direction, scope, t, viewKey]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load();
    }, [load]);

    useEffect(() => {
        if (loadedKeyRef.current !== viewKey) return;
        setCacheEntry(scope, cacheKey, requests);
    }, [requests, scope, cacheKey, viewKey]);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    return { requests, loading, error, reload: load };
}
