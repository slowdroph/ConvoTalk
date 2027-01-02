import {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useTranslation } from "react-i18next";
import { getActivity } from "../../services/activity";
import type { ActivityFilter } from "../../services/activity";
import { useActivity } from "../../hooks/useActivity";
import { SocketContext } from "../../contexts/SocketContext";
import { getErrorMessage } from "../../utils/errors";
import type {
    ActivityItemPayload,
    ActivityReadPayload,
} from "../../types";
import type { ActivityProviderEvent } from "./types";
import {
    matchesActivityFilter,
    sortActivityItems,
} from "./activityFilter";
import {
    applyReadMarkersToItem,
    applyReadMarkersToList,
    createReadMarkers,
    recordReadMarkers,
    type ActivityReadMarkers,
    type ActivityReadStateInput,
} from "./readMarkers";

const PAGE_SIZE = 20;
const AT_TOP_THRESHOLD = 24;
const OPTIMISTIC_READ_AT = "1970-01-01T00:00:00.000Z";

export interface ActivityAnnouncement {
    id: number;
    key: string;
    actor?: string;
}

interface LoadFirstPageOptions {
    generation: number;
    filter: ActivityFilter;
    silent?: boolean;
    focusOnLoad?: boolean;
}

function normalizeCursor(value: unknown): string | null {
    return typeof value === "string" && value.length > 0 ? value : null;
}

export function useActivityInbox(filter: ActivityFilter) {
    const activity = useActivity();
    const activityRef = useRef(activity);
    const { t } = useTranslation("activity");
    const tRef = useRef(t);
    const socketContext = useContext(SocketContext);
    const connected = socketContext?.connected ?? false;
    const filterRef = useRef<ActivityFilter>(filter);

    const [items, setItems] = useState<ActivityItemPayload[]>([]);
    const itemsRef = useRef<ActivityItemPayload[]>([]);
    const [loading, setLoading] = useState(true);
    const loadingRef = useRef(true);
    const [error, setError] = useState<string | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const nextCursorRef = useRef<string | null>(null);
    const loadingMoreRef = useRef(false);
    const firstInFlightRef = useRef<number | null>(null);
    const requestSeqRef = useRef(0);
    const generationRef = useRef(0);
    const mountedRef = useRef(true);
    const isAtTopRef = useRef(true);
    const knownIdsRef = useRef<Set<string>>(new Set());
    const liveBufferRef = useRef<Map<string, ActivityItemPayload>>(new Map());
    const [liveBuffer, setLiveBuffer] = useState<ActivityItemPayload[]>([]);
    const readMarkersRef = useRef<ActivityReadMarkers>(createReadMarkers());
    const [optimisticReadIds, setOptimisticReadIds] = useState<Set<string>>(
        () => new Set(),
    );
    const needsRefreshRef = useRef(false);
    const [needsRefresh, setNeedsRefresh] = useState(false);
    const focusAfterLoadRef = useRef(false);
    const [focusNewestNonce, setFocusNewestNonce] = useState(0);
    const [markingAll, setMarkingAll] = useState(false);
    const markingAllRef = useRef(false);
    const [announcement, setAnnouncement] =
        useState<ActivityAnnouncement | null>(null);
    const announcementSeqRef = useRef(0);

    useEffect(() => {
        activityRef.current = activity;
        tRef.current = t;
        filterRef.current = filter;
    });

    const syncLiveBuffer = useCallback(() => {
        if (mountedRef.current) {
            setLiveBuffer([...liveBufferRef.current.values()]);
        }
    }, []);

    const setNeedsRefreshFlag = useCallback((value: boolean) => {
        needsRefreshRef.current = value;
        if (mountedRef.current) setNeedsRefresh(value);
    }, []);

    const announce = useCallback(
        (key: string, values: Omit<ActivityAnnouncement, "id" | "key"> = {}) => {
            if (!mountedRef.current) return;
            announcementSeqRef.current += 1;
            setAnnouncement({
                id: announcementSeqRef.current,
                key,
                ...values,
            });
        },
        [],
    );

    const commitItems = useCallback(
        (
            next:
                | ActivityItemPayload[]
                | ((previous: ActivityItemPayload[]) => ActivityItemPayload[]),
        ) => {
            const value =
                typeof next === "function" ? next(itemsRef.current) : next;
            itemsRef.current = value;
            if (mountedRef.current) setItems(value);
        },
        [],
    );

    const applyReadState = useCallback(
        (input: ActivityReadStateInput) => {
            const markers = readMarkersRef.current;
            recordReadMarkers(markers, input);

            const result = applyReadMarkersToList(itemsRef.current, markers);
            if (result.changed) commitItems(result.items);

            let bufferChanged = false;
            for (const [id, item] of [...liveBufferRef.current.entries()]) {
                const updated = applyReadMarkersToItem(item, markers);
                if (
                    filterRef.current === "unread" &&
                    updated.readAt !== null
                ) {
                    liveBufferRef.current.delete(id);
                    bufferChanged = true;
                } else if (updated !== item) {
                    liveBufferRef.current.set(id, updated);
                    bufferChanged = true;
                }
            }
            if (bufferChanged) syncLiveBuffer();
        },
        [commitItems, syncLiveBuffer],
    );

    const applyReadPayload = useCallback(
        (payload: Pick<ActivityReadPayload, "ids" | "through"> | undefined) => {
            if (!payload) return;
            applyReadState({ ids: payload.ids, through: payload.through });
        },
        [applyReadState],
    );

    const loadFirstPage = useCallback(
        async (options: LoadFirstPageOptions) => {
            const seq = requestSeqRef.current + 1;
            requestSeqRef.current = seq;
            firstInFlightRef.current = seq;
            loadingMoreRef.current = false;

            if (!options.silent || itemsRef.current.length === 0) {
                loadingRef.current = true;
                setLoading(true);
            }
            setLoadingMore(false);
            setError(null);
            setLoadMoreError(null);

            const token = activityRef.current.captureListCountToken();

            try {
                const data = await getActivity({
                    filter: options.filter,
                    limit: PAGE_SIZE,
                });
                if (
                    !mountedRef.current ||
                    generationRef.current !== options.generation ||
                    requestSeqRef.current !== seq
                ) {
                    return;
                }

                if (firstInFlightRef.current === seq) {
                    firstInFlightRef.current = null;
                }
                loadingRef.current = false;

                activityRef.current.applyListCountSnapshot(token, {
                    unreadCount: data.unreadCount,
                    unreadCountComplete: data.unreadCountComplete,
                });

                const markers = readMarkersRef.current;
                const responseItems = (
                    Array.isArray(data.items) ? data.items : []
                ).map((item) => applyReadMarkersToItem(item, markers));
                const bufferedItems = [...liveBufferRef.current.values()]
                    .map((item) => applyReadMarkersToItem(item, markers))
                    .filter((item) =>
                        matchesActivityFilter(item, options.filter),
                    );

                const mergedById = new Map<string, ActivityItemPayload>();
                for (const item of responseItems) {
                    mergedById.set(item.id, item);
                }
                for (const item of bufferedItems) {
                    if (!mergedById.has(item.id)) {
                        mergedById.set(item.id, item);
                    }
                }
                const merged = sortActivityItems([...mergedById.values()]);
                const mergedIds = new Set(merged.map((item) => item.id));

                for (const id of [...liveBufferRef.current.keys()]) {
                    if (mergedIds.has(id)) {
                        liveBufferRef.current.delete(id);
                    }
                }

                knownIdsRef.current.clear();
                for (const id of mergedIds) knownIdsRef.current.add(id);
                for (const id of liveBufferRef.current.keys()) {
                    knownIdsRef.current.add(id);
                }

                commitItems(merged);
                syncLiveBuffer();
                const cursor = normalizeCursor(data.nextCursor);
                nextCursorRef.current = cursor;
                setNextCursor(cursor);
                setLoading(false);
                setLoadingMore(false);
                setError(null);
                setLoadMoreError(null);

                if (options.focusOnLoad || focusAfterLoadRef.current) {
                    focusAfterLoadRef.current = false;
                    setFocusNewestNonce((nonce) => nonce + 1);
                }
            } catch (err) {
                if (
                    !mountedRef.current ||
                    generationRef.current !== options.generation ||
                    requestSeqRef.current !== seq
                ) {
                    return;
                }
                if (firstInFlightRef.current === seq) {
                    firstInFlightRef.current = null;
                }
                loadingRef.current = false;
                setLoading(false);
                setError(getErrorMessage(err, tRef.current("errors.load")));
            }
        },
        [commitItems, syncLiveBuffer],
    );

    const startFilter = useCallback(
        async (nextFilter: ActivityFilter) => {
            const generation = generationRef.current + 1;
            generationRef.current = generation;
            requestSeqRef.current += 1;
            firstInFlightRef.current = null;
            loadingMoreRef.current = false;
            isAtTopRef.current = true;
            liveBufferRef.current.clear();
            knownIdsRef.current.clear();
            itemsRef.current = [];
            nextCursorRef.current = null;

            commitItems([]);
            syncLiveBuffer();
            setOptimisticReadIds(new Set());
            setNeedsRefreshFlag(false);
            setNextCursor(null);
            setError(null);
            setLoadMoreError(null);
            setLoadingMore(false);
            setLoading(true);
            loadingRef.current = true;

            await loadFirstPage({
                generation,
                filter: nextFilter,
                silent: false,
            });
        },
        [
            commitItems,
            loadFirstPage,
            setNeedsRefreshFlag,
            syncLiveBuffer,
        ],
    );

    const handleIncomingItem = useCallback(
        (item: ActivityItemPayload) => {
            if (!mountedRef.current) return;
            const id = item?.id;
            if (typeof id !== "string" || id.length === 0) return;
            if (
                knownIdsRef.current.has(id) ||
                liveBufferRef.current.has(id) ||
                itemsRef.current.some((entry) => entry.id === id)
            ) {
                return;
            }

            if (item.readAt !== null) {
                recordReadMarkers(
                    readMarkersRef.current,
                    { ids: [id] },
                    item.readAt,
                );
            }
            const withMarkers = applyReadMarkersToItem(
                item,
                readMarkersRef.current,
            );
            if (!matchesActivityFilter(withMarkers, filterRef.current)) {
                return;
            }

            knownIdsRef.current.add(id);

            const canInsertAtTop =
                firstInFlightRef.current === null &&
                !loadingRef.current &&
                isAtTopRef.current;

            if (canInsertAtTop) {
                commitItems((previous) =>
                    previous.some((entry) => entry.id === id)
                        ? previous
                        : sortActivityItems([withMarkers, ...previous]),
                );
                announce("announce.newItem", {
                    actor:
                        withMarkers.actor?.name?.trim() ||
                        tRef.current("row.someone"),
                });
                return;
            }

            liveBufferRef.current.set(id, withMarkers);
            syncLiveBuffer();
            announce("announce.newActivity");
        },
        [announce, commitItems, syncLiveBuffer],
    );

    const handleReadEvent = useCallback(
        (payload: Pick<ActivityReadPayload, "ids" | "through">) => {
            if (!mountedRef.current) return;
            applyReadPayload(payload);
        },
        [applyReadPayload],
    );

    const { subscribe } = activity;

    useEffect(() => {
        const liveBuffer = liveBufferRef.current;
        const knownIds = knownIdsRef.current;
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            generationRef.current += 1;
            requestSeqRef.current += 1;
            firstInFlightRef.current = null;
            loadingMoreRef.current = false;
            liveBuffer.clear();
            knownIds.clear();
        };
    }, []);

    useEffect(() => {
        return subscribe((event: ActivityProviderEvent) => {
            if (!mountedRef.current) return;
            if (event.kind === "item") {
                handleIncomingItem(event.item);
            } else {
                handleReadEvent(event.payload);
            }
        });
    }, [subscribe, handleIncomingItem, handleReadEvent]);

    useEffect(() => {
        // A filter switch must drop the previous list before fetching the next.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void startFilter(filter);
    }, [filter, startFilter]);

    const loadMore = useCallback(async () => {
        if (
            !mountedRef.current ||
            loadingMoreRef.current ||
            loadingRef.current ||
            firstInFlightRef.current !== null
        ) {
            return;
        }
        const cursor = nextCursorRef.current;
        if (!cursor) return;

        const generation = generationRef.current;
        const filterValue = filterRef.current;
        const seq = requestSeqRef.current + 1;
        requestSeqRef.current = seq;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        setLoadMoreError(null);

        const token = activityRef.current.captureListCountToken();

        try {
            const data = await getActivity({
                filter: filterValue,
                limit: PAGE_SIZE,
                cursor,
            });
            if (
                !mountedRef.current ||
                generationRef.current !== generation ||
                requestSeqRef.current !== seq
            ) {
                return;
            }

            activityRef.current.applyListCountSnapshot(token, {
                unreadCount: data.unreadCount,
                unreadCountComplete: data.unreadCountComplete,
            });

            const markers = readMarkersRef.current;
            const incoming = (Array.isArray(data.items) ? data.items : []).map(
                (item) => applyReadMarkersToItem(item, markers),
            );
            const additions: ActivityItemPayload[] = [];
            for (const item of incoming) {
                if (knownIdsRef.current.has(item.id)) continue;
                knownIdsRef.current.add(item.id);
                additions.push(item);
            }
            if (additions.length > 0) {
                commitItems([...itemsRef.current, ...additions]);
            }
            const cursorNext = normalizeCursor(data.nextCursor);
            nextCursorRef.current = cursorNext;
            setNextCursor(cursorNext);
            setLoadMoreError(null);
        } catch (err) {
            if (
                !mountedRef.current ||
                generationRef.current !== generation ||
                requestSeqRef.current !== seq
            ) {
                return;
            }
            setLoadMoreError(
                getErrorMessage(err, tRef.current("errors.loadMore")),
            );
        } finally {
            if (
                mountedRef.current &&
                generationRef.current === generation &&
                requestSeqRef.current === seq
            ) {
                loadingMoreRef.current = false;
                setLoadingMore(false);
            }
        }
    }, [commitItems]);

    const retry = useCallback(() => {
        return loadFirstPage({
            generation: generationRef.current,
            filter: filterRef.current,
            silent: itemsRef.current.length > 0,
        });
    }, [loadFirstPage]);

    const retryLoadMore = useCallback(() => loadMore(), [loadMore]);

    const markItemRead = useCallback(
        async (id: string) => {
            if (!mountedRef.current) return;
            setOptimisticReadIds((previous) => {
                const next = new Set(previous);
                next.add(id);
                return next;
            });
            try {
                const payload = await activityRef.current.markActivityRead({
                    ids: [id],
                });
                if (!mountedRef.current) return;
                applyReadPayload(payload);
                setOptimisticReadIds((previous) => {
                    if (!previous.has(id)) return previous;
                    const next = new Set(previous);
                    next.delete(id);
                    return next;
                });
            } catch (err) {
                if (mountedRef.current) {
                    setOptimisticReadIds((previous) => {
                        if (!previous.has(id)) return previous;
                        const next = new Set(previous);
                        next.delete(id);
                        return next;
                    });
                }
                if (activityRef.current.countStatus !== "reconciling") {
                    try {
                        activityRef.current.refreshCount();
                    } catch {
                        // Provider reconciliation is best effort here.
                    }
                }
                throw err;
            }
        },
        [applyReadPayload],
    );

    const markAllRead = useCallback(async () => {
        if (markingAllRef.current || !mountedRef.current) return;
        const current = activityRef.current;
        if (
            current.unreadCount === 0 &&
            current.unreadCountComplete === true
        ) {
            return;
        }

        markingAllRef.current = true;
        setMarkingAll(true);
        try {
            const payload = await current.markAllActivityRead();
            if (!mountedRef.current) return;
            applyReadPayload(payload);
            announce("announce.allRead");
        } catch (err) {
            if (
                mountedRef.current &&
                activityRef.current.countStatus !== "reconciling"
            ) {
                try {
                    activityRef.current.refreshCount();
                } catch {
                    // Provider reconciliation is best effort here.
                }
            }
            throw err;
        } finally {
            markingAllRef.current = false;
            if (mountedRef.current) setMarkingAll(false);
        }
    }, [announce, applyReadPayload]);

    const handleScroll = useCallback((scrollTop: number) => {
        isAtTopRef.current = scrollTop <= AT_TOP_THRESHOLD;
    }, []);

    const showNewActivity = useCallback(() => {
        if (!mountedRef.current) return;
        isAtTopRef.current = true;
        const markers = readMarkersRef.current;
        const buffered = sortActivityItems(
            [...liveBufferRef.current.values()]
                .map((item) => applyReadMarkersToItem(item, markers))
                .filter((item) =>
                    matchesActivityFilter(item, filterRef.current),
                ),
        );

        let flushed = false;
        if (buffered.length > 0) {
            for (const item of buffered) {
                liveBufferRef.current.delete(item.id);
            }
            const existingIds = new Set(
                itemsRef.current.map((item) => item.id),
            );
            const additions = buffered.filter(
                (item) => !existingIds.has(item.id),
            );
            for (const item of additions) knownIdsRef.current.add(item.id);
            if (additions.length > 0) {
                commitItems(
                    sortActivityItems([...additions, ...itemsRef.current]),
                );
            }
            syncLiveBuffer();
            flushed = true;
        }

        if (needsRefreshRef.current) {
            setNeedsRefreshFlag(false);
            void loadFirstPage({
                generation: generationRef.current,
                filter: filterRef.current,
                silent: itemsRef.current.length > 0,
                focusOnLoad: true,
            });
        }

        if (flushed) {
            setFocusNewestNonce((nonce) => nonce + 1);
            announce("announce.newActivityShown");
        }
    }, [
        announce,
        commitItems,
        loadFirstPage,
        setNeedsRefreshFlag,
        syncLiveBuffer,
    ]);

    const handleRecovery = useCallback(() => {
        if (!mountedRef.current) return;
        activityRef.current.refreshCount();
        if (isAtTopRef.current || itemsRef.current.length === 0) {
            void loadFirstPage({
                generation: generationRef.current,
                filter: filterRef.current,
                silent: itemsRef.current.length > 0,
            });
        } else {
            setNeedsRefreshFlag(true);
            announce("announce.newActivity");
        }
    }, [announce, loadFirstPage, setNeedsRefreshFlag]);

    const previousConnectedRef = useRef(connected);
    const hasConnectedRef = useRef(connected);
    useEffect(() => {
        const wasConnected = previousConnectedRef.current;
        previousConnectedRef.current = connected;
        if (!connected || wasConnected) return;
        if (hasConnectedRef.current) {
            handleRecovery();
        } else {
            hasConnectedRef.current = true;
        }
    }, [connected, handleRecovery]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const handleOnline = () => handleRecovery();
        window.addEventListener("online", handleOnline);
        return () => window.removeEventListener("online", handleOnline);
    }, [handleRecovery]);

    const displayItems = useMemo(() => {
        const withOptimistic =
            optimisticReadIds.size === 0
                ? items
                : items.map((item) =>
                      optimisticReadIds.has(item.id) && item.readAt === null
                          ? { ...item, readAt: OPTIMISTIC_READ_AT }
                          : item,
                  );
        return filter === "unread"
            ? withOptimistic.filter((item) => item.readAt === null)
            : withOptimistic;
    }, [filter, items, optimisticReadIds]);

    const bufferedVisible = useMemo(
        () =>
            sortActivityItems(
                liveBuffer.filter((item) =>
                    matchesActivityFilter(item, filter),
                ),
            ),
        [filter, liveBuffer],
    );

    const markAllDisabled =
        markingAll ||
        (activity.unreadCount === 0 && activity.unreadCountComplete === true);

    return {
        items: displayItems,
        loading,
        error,
        loadingMore,
        loadMoreError,
        nextCursor,
        hasNewActivity: bufferedVisible.length > 0 || needsRefresh,
        newActivityCount: bufferedVisible.length,
        announcement,
        focusNewestNonce,
        markingAll,
        markAllDisabled,
        unreadCount: activity.unreadCount,
        unreadCountComplete: activity.unreadCountComplete,
        countStatus: activity.countStatus,
        refreshCount: activity.refreshCount,
        loadMore,
        retry,
        retryLoadMore,
        markItemRead,
        markAllRead,
        showNewActivity,
        handleScroll,
    };
}
