import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import api from "../services/api";
import {
    markConversationRead,
    markConversationUnread,
    updateConversationPreferences,
} from "../services/rooms";
import { useAuth } from "../hooks/useAuth";
import { useSocket } from "../hooks/useSocket";
import { useCacheScope } from "../hooks/useCacheScope";
import {
    getCacheEntry,
    removeCacheEntry,
    setCacheEntry,
} from "../lib/dataCache";
import { RoomsContext } from "../contexts/RoomsContext";
import type {
    ConversationStatePayload,
    Room,
} from "../types";
import type {
    ConversationMutationResult,
    ConversationOperationIntent,
    ConversationPreferencesPatch,
    ConversationState,
    NormalizedConversationRecord,
} from "../features/chat/conversation/types";
import {
    extractRoomBaseFields,
    normalizeRoomList,
    parseConversationMessageEvent,
    parseConversationStatePayload,
    parseRoomsCache,
    projectNormalizedRoom,
    serializeRoomsCache,
} from "../features/chat/conversation/normalize";
import {
    applyAuthoritativeState,
    applyConversationMessageDelta,
    projectConversationRecord,
    projectConversationState,
    reconcileSnapshot,
} from "../features/chat/conversation/reconciler";
import { ConversationQueue } from "../features/chat/conversation/queue";
import { createBoundedMessageDedupe } from "../features/chat/conversation/refs";
import {
    selectArchivedUnreadHint,
    selectConversationSections,
    selectMentionUnreadCountMap,
    selectTotalUnread,
    selectUnreadCountMap,
} from "../features/chat/conversation/selectors";

const ROOMS_CACHE_KEY = "rooms";

interface FetchOptions {
    background: boolean;
}

type RefetchSource = "trigger" | "repair";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function RoomsProvider({ children }: { children: ReactNode }) {
    const { t } = useTranslation("chat");
    const { user } = useAuth();
    const { socket, connected } = useSocket();
    const scope = useCacheScope();
    const userId = user?._id ?? null;
    const authKey = `${scope}\u0000${userId ?? ""}`;

    const [initialCache] = useState<NormalizedConversationRecord[] | null>(
        () =>
            parseRoomsCache(
                getCacheEntry<unknown>(scope, ROOMS_CACHE_KEY)?.data,
            ),
    );
    const [records, setRecords] = useState<NormalizedConversationRecord[]>(
        () => initialCache ?? [],
    );
    const [queueVersion, setQueueVersion] = useState(0);
    const [activeRoom, setActiveRoomState] = useState<string | null>(null);
    const [roomsLoading, setRoomsLoading] = useState(initialCache === null);
    const [roomsError, setRoomsError] = useState<string | null>(null);
    const [activeAuthKey, setActiveAuthKey] = useState(authKey);

    const tRef = useRef(t);
    const authKeyRef = useRef(authKey);
    const scopeRef = useRef(scope);
    const userIdRef = useRef(userId);
    const previousScopeRef = useRef(scope);
    const mountedRef = useRef(true);
    const recordsRef = useRef<NormalizedConversationRecord[]>(records);
    const activeRoomRef = useRef<string | null>(null);
    const generationRef = useRef(0);
    const requestSeqRef = useRef(0);
    const listEpochRef = useRef(0);
    const loadedRef = useRef(initialCache !== null);
    const initialLoadRef = useRef(false);
    const initialCacheMigratedRef = useRef(false);
    const firstConnectRef = useRef(!connected);
    const previousConnectedRef = useRef(connected);
    const activeFetchesRef = useRef(0);
    const scheduledTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
        null,
    );
    const pendingFollowUpRef = useRef(false);
    const repairAllowedRef = useRef(true);
    const messageDeltaSeqRef = useRef(0);
    const roomDeltaSeqRef = useRef<Map<string, number>>(new Map());
    const unreconciledDeltaRoomsRef = useRef<Set<string>>(new Set());
    const removedRoomTombstonesRef = useRef<Set<string>>(new Set());
    const dedupeRef = useRef(createBoundedMessageDedupe());
    const startFetchRef = useRef<
        ((options: FetchOptions) => Promise<Room[] | null>) | null
    >(null);

    const commitRecords = useCallback(
        (nextRecords: NormalizedConversationRecord[]) => {
            recordsRef.current = nextRecords;
            if (mountedRef.current) setRecords(nextRecords);
        },
        [],
    );

    const commitActiveRoom = useCallback((roomId: string | null) => {
        activeRoomRef.current = roomId;
        if (mountedRef.current) setActiveRoomState(roomId);
    }, []);

    const clearScheduledRefetch = useCallback(() => {
        if (scheduledTimerRef.current !== null) {
            clearTimeout(scheduledTimerRef.current);
            scheduledTimerRef.current = null;
        }
        pendingFollowUpRef.current = false;
    }, []);

    const queueBackgroundFetch = useCallback(() => {
        if (!mountedRef.current) return;
        if (scheduledTimerRef.current !== null) return;
        if (activeFetchesRef.current > 0) {
            pendingFollowUpRef.current = true;
            return;
        }
        const generation = generationRef.current;
        scheduledTimerRef.current = setTimeout(() => {
            scheduledTimerRef.current = null;
            if (
                !mountedRef.current ||
                generationRef.current !== generation
            ) {
                return;
            }
            void startFetchRef.current?.({ background: true });
        }, 0);
    }, []);

    const scheduleRefetch = useCallback(
        (source: RefetchSource = "trigger") => {
            if (!mountedRef.current) return;
            if (source === "trigger") {
                repairAllowedRef.current = true;
            } else {
                if (!repairAllowedRef.current) return;
                repairAllowedRef.current = false;
            }
            queueBackgroundFetch();
        },
        [queueBackgroundFetch],
    );

    const persistConfirmedCache = useCallback(
        (nextRecords: readonly NormalizedConversationRecord[]) => {
            if (unreconciledDeltaRoomsRef.current.size > 0) return;
            setCacheEntry(
                scopeRef.current,
                ROOMS_CACHE_KEY,
                serializeRoomsCache(nextRecords),
            );
        },
        [],
    );

    const applyAuthoritativeStateForRoom = useCallback(
        (roomId: string, incoming: ConversationState): boolean => {
            const currentRecords = recordsRef.current;
            const index = currentRecords.findIndex(
                (record) => record.roomId === roomId,
            );
            if (index === -1) {
                scheduleRefetch("trigger");
                return false;
            }
            const hasPendingDelta =
                unreconciledDeltaRoomsRef.current.has(roomId);
            const result = applyAuthoritativeState(
                currentRecords[index],
                incoming,
                { preserveDerivedCounts: hasPendingDelta },
            );
            if (result.outcome === "applied") {
                const nextRecords = [...currentRecords];
                nextRecords[index] = result.record;
                commitRecords(nextRecords);
                if (result.gap) scheduleRefetch("trigger");
                if (!hasPendingDelta) persistConfirmedCache(nextRecords);
            }
            if (hasPendingDelta) scheduleRefetch("trigger");
            return result.outcome !== "ignored";
        },
        [commitRecords, persistConfirmedCache, scheduleRefetch],
    );

    const updateRoom = useCallback(
        (room: Room) => {
            const incomingBase = extractRoomBaseFields(room);
            if (!incomingBase) return;
            const currentRecords = recordsRef.current;
            const index = currentRecords.findIndex(
                (record) => record.roomId === incomingBase._id,
            );
            if (index === -1) return;
            const nextRecords = [...currentRecords];
            nextRecords[index] = {
                ...nextRecords[index],
                base: {
                    ...nextRecords[index].base,
                    ...incomingBase,
                },
            };
            commitRecords(nextRecords);
            persistConfirmedCache(nextRecords);
        },
        [commitRecords, persistConfirmedCache],
    );

    const removeRoomFromCache = useCallback((roomId: string) => {
        const currentScope = scopeRef.current;
        const cached = parseRoomsCache(
            getCacheEntry<unknown>(currentScope, ROOMS_CACHE_KEY)?.data,
        );
        if (cached === null) return;
        const remaining = cached.filter(
            (record) => record.roomId !== roomId,
        );
        if (remaining.length === cached.length) return;
        setCacheEntry(
            currentScope,
            ROOMS_CACHE_KEY,
            serializeRoomsCache(remaining),
        );
    }, []);

    const executeIntent = useCallback(
        (
            roomId: string,
            intent: ConversationOperationIntent,
        ): Promise<unknown> => {
            if (intent.kind === "preferences") {
                return updateConversationPreferences(roomId, intent.patch);
            }
            if (intent.kind === "unread") {
                return markConversationUnread(roomId);
            }
            return markConversationRead(roomId);
        },
        [],
    );

    const applyQueueResponse = useCallback(
        (
            roomId: string,
            _intent: ConversationOperationIntent,
            response: unknown,
        ): ConversationStatePayload => {
            const parsed = parseConversationStatePayload(response);
            if (!parsed || parsed.roomId !== roomId) {
                throw new Error("Invalid conversation state response");
            }
            applyAuthoritativeStateForRoom(roomId, parsed.state);
            return {
                roomId: parsed.roomId,
                preferences: parsed.state.preferences,
                unreadCount: parsed.state.unreadCount,
                mentionUnreadCount: parsed.state.mentionUnreadCount,
                revision: parsed.state.revision,
            };
        },
        [applyAuthoritativeStateForRoom],
    );

    const [queue] = useState(() => new ConversationQueue());

    const cancelRoomQueueAndMemory = useCallback(
        (roomId: string) => {
            queue.cancelRoom(roomId);
            dedupeRef.current.clearRoom(roomId);
            roomDeltaSeqRef.current.delete(roomId);
            unreconciledDeltaRoomsRef.current.delete(roomId);
        },
        [queue],
    );

    const removeRoomInternal = useCallback(
        (roomId: string): boolean => {
            if (typeof roomId !== "string" || roomId.trim() === "") {
                return false;
            }
            const tombstoned =
                removedRoomTombstonesRef.current.has(roomId);
            const currentRecords = recordsRef.current;
            const exists = currentRecords.some(
                (record) => record.roomId === roomId,
            );
            if (!exists && tombstoned) return false;

            removedRoomTombstonesRef.current.add(roomId);
            const remaining = exists
                ? currentRecords.filter(
                      (record) => record.roomId !== roomId,
                  )
                : currentRecords;
            if (exists) commitRecords(remaining);
            cancelRoomQueueAndMemory(roomId);
            listEpochRef.current += 1;
            removeRoomFromCache(roomId);
            if (activeRoomRef.current === roomId) {
                commitActiveRoom(remaining[0]?.roomId ?? null);
            }
            return exists;
        },
        [
            cancelRoomQueueAndMemory,
            commitActiveRoom,
            commitRecords,
            removeRoomFromCache,
        ],
    );

    const startFetch = useCallback(
        async ({ background }: FetchOptions): Promise<Room[] | null> => {
            if (!mountedRef.current) return null;
            const generation = generationRef.current;
            const requestScope = scopeRef.current;
            const requestUserId = userIdRef.current;
            const seq = requestSeqRef.current + 1;
            requestSeqRef.current = seq;
            const epoch = listEpochRef.current;
            const requestStartDeltaSeq = messageDeltaSeqRef.current;

            if (!background) setRoomsError(null);
            if (!loadedRef.current) setRoomsLoading(true);
            activeFetchesRef.current += 1;

            const isCurrentRequest = () =>
                generationRef.current === generation &&
                requestSeqRef.current === seq &&
                scopeRef.current === requestScope &&
                userIdRef.current === requestUserId;

            try {
                const { data } = await api.get<unknown>("/rooms");
                if (!isCurrentRequest()) return null;
                if (listEpochRef.current !== epoch) {
                    scheduleRefetch("trigger");
                    return null;
                }

                const normalized = normalizeRoomList(data);
                if (
                    !normalized ||
                    !Array.isArray(data) ||
                    normalized.length !== data.length
                ) {
                    throw new Error("Invalid rooms response");
                }

                const result = reconcileSnapshot(
                    recordsRef.current,
                    normalized,
                    {
                        requestStartDeltaSeq,
                        getRoomDeltaSeq: (roomId) =>
                            roomDeltaSeqRef.current.get(roomId) ?? 0,
                    },
                );

                if (result.removedRoomIds.length > 0) {
                    listEpochRef.current += 1;
                    for (const removedId of result.removedRoomIds) {
                        removedRoomTombstonesRef.current.add(removedId);
                        queue.cancelRoom(removedId);
                        dedupeRef.current.clearRoom(removedId);
                        roomDeltaSeqRef.current.delete(removedId);
                        unreconciledDeltaRoomsRef.current.delete(removedId);
                        removeRoomFromCache(removedId);
                    }
                    if (
                        activeRoomRef.current &&
                        result.removedRoomIds.includes(
                            activeRoomRef.current,
                        )
                    ) {
                        commitActiveRoom(
                            result.records[0]?.roomId ?? null,
                        );
                    }
                }

                for (const snapshotRecord of normalized) {
                    removedRoomTombstonesRef.current.delete(
                        snapshotRecord.roomId,
                    );
                    if (
                        !result.deltaConflictRoomIds.includes(
                            snapshotRecord.roomId,
                        ) &&
                        !result.lowerRevisionRoomIds.includes(
                            snapshotRecord.roomId,
                        )
                    ) {
                        unreconciledDeltaRoomsRef.current.delete(
                            snapshotRecord.roomId,
                        );
                    }
                }

                commitRecords(result.records);
                loadedRef.current = true;
                if (mountedRef.current) setRoomsError(null);
                if (!result.needsRefetch) {
                    repairAllowedRef.current = true;
                }

                const canPersistCache =
                    !result.needsRefetch &&
                    unreconciledDeltaRoomsRef.current.size === 0 &&
                    result.lowerRevisionRoomIds.length === 0 &&
                    result.deltaConflictRoomIds.length === 0;
                if (canPersistCache) {
                    setCacheEntry(
                        requestScope,
                        ROOMS_CACHE_KEY,
                        serializeRoomsCache(result.records),
                    );
                }
                if (result.needsRefetch) scheduleRefetch("repair");
                return result.records.map(projectNormalizedRoom);
            } catch {
                if (
                    isCurrentRequest() &&
                    !loadedRef.current &&
                    !background
                ) {
                    setRoomsError(tRef.current("sidebar.roomsLoadError"));
                }
                return null;
            } finally {
                activeFetchesRef.current = Math.max(
                    0,
                    activeFetchesRef.current - 1,
                );
                if (isCurrentRequest() && mountedRef.current) {
                    setRoomsLoading(false);
                }
                if (
                    activeFetchesRef.current === 0 &&
                    pendingFollowUpRef.current &&
                    mountedRef.current
                ) {
                    pendingFollowUpRef.current = false;
                    queueBackgroundFetch();
                }
            }
        },
        [
            commitActiveRoom,
            commitRecords,
            queue,
            queueBackgroundFetch,
            removeRoomFromCache,
            scheduleRefetch,
        ],
    );

    const loadRooms = useCallback((): Promise<Room[] | null> => {
        if (!mountedRef.current) return Promise.resolve(null);
        clearScheduledRefetch();
        repairAllowedRef.current = true;
        return startFetch({ background: false });
    }, [clearScheduledRefetch, startFetch]);

    const handleConversationUpdated = useCallback(
        (payload: unknown) => {
            const parsed = parseConversationStatePayload(payload);
            if (!parsed) return;
            applyAuthoritativeStateForRoom(parsed.roomId, parsed.state);
        },
        [applyAuthoritativeStateForRoom],
    );

    const handleConversationMessage = useCallback(
        (payload: unknown) => {
            const event = parseConversationMessageEvent(payload);
            if (!event) return;
            if (dedupeRef.current.has(event.roomId, event.messageId)) {
                return;
            }
            dedupeRef.current.add(event.roomId, event.messageId);
            const currentRecords = recordsRef.current;
            const index = currentRecords.findIndex(
                (record) => record.roomId === event.roomId,
            );
            if (index === -1) {
                scheduleRefetch("trigger");
                return;
            }

            const delta = applyConversationMessageDelta(
                currentRecords[index],
                event,
                {
                    currentUserId: userIdRef.current,
                    activeRoomId: activeRoomRef.current,
                },
            );
            if (!delta.changed) return;

            const nextRecords = [...currentRecords];
            nextRecords[index] = delta.record;
            commitRecords(nextRecords);

            const seq = messageDeltaSeqRef.current + 1;
            messageDeltaSeqRef.current = seq;
            roomDeltaSeqRef.current.set(event.roomId, seq);
            unreconciledDeltaRoomsRef.current.add(event.roomId);
        },
        [commitRecords, scheduleRefetch],
    );

    const handleConversationRemoved = useCallback(
        (payload: unknown) => {
            if (!isRecord(payload)) return;
            if (
                typeof payload.roomId !== "string" ||
                payload.roomId.trim() === ""
            ) {
                return;
            }
            if (
                payload.reason !== "left" &&
                payload.reason !== "removed" &&
                payload.reason !== "deleted"
            ) {
                return;
            }
            removeRoomInternal(payload.roomId);
        },
        [removeRoomInternal],
    );

    const handleRoomDeleted = useCallback(
        (roomId: unknown) => {
            if (typeof roomId !== "string") return;
            removeRoomInternal(roomId);
        },
        [removeRoomInternal],
    );

    const setActiveRoom = useCallback(
        (roomId: string | null) => {
            commitActiveRoom(roomId);
        },
        [commitActiveRoom],
    );

    const enqueueAction = useCallback(
        (
            roomId: string,
            intent: ConversationOperationIntent,
        ): Promise<ConversationMutationResult> => {
            if (
                !mountedRef.current ||
                typeof roomId !== "string" ||
                roomId.trim() === ""
            ) {
                return Promise.resolve({
                    ok: false,
                    cancelled: true,
                } as ConversationMutationResult);
            }
            if (
                !recordsRef.current.some(
                    (record) => record.roomId === roomId,
                )
            ) {
                return Promise.resolve({ ok: false });
            }
            return queue.enqueue(roomId, intent, {
                getGeneration: () => generationRef.current,
                hasRoom: (id) =>
                    recordsRef.current.some(
                        (record) => record.roomId === id,
                    ),
                execute: (id, operationIntent) =>
                    executeIntent(id, operationIntent),
                applyResponse: (id, operationIntent, response) =>
                    applyQueueResponse(id, operationIntent, response),
                onChange: () => {
                    if (mountedRef.current) {
                        setQueueVersion((version) => version + 1);
                    }
                },
            });
        },
        [applyQueueResponse, executeIntent, queue],
    );

    const requestRoomRead = useCallback(
        (roomId: string) => enqueueAction(roomId, { kind: "read" }),
        [enqueueAction],
    );

    const setRoomPreferences = useCallback(
        (
            roomId: string,
            patch: ConversationPreferencesPatch,
        ): Promise<ConversationMutationResult> => {
            const cleanPatch: ConversationPreferencesPatch = {};
            if (patch && typeof patch === "object") {
                if (typeof patch.pinned === "boolean") {
                    cleanPatch.pinned = patch.pinned;
                }
                if (typeof patch.muted === "boolean") {
                    cleanPatch.muted = patch.muted;
                }
                if (typeof patch.archived === "boolean") {
                    cleanPatch.archived = patch.archived;
                }
            }
            if (Object.keys(cleanPatch).length === 0) {
                return Promise.resolve({ ok: false });
            }
            return enqueueAction(roomId, {
                kind: "preferences",
                patch: cleanPatch,
            });
        },
        [enqueueAction],
    );

    const markRoomUnread = useCallback(
        (roomId: string) => enqueueAction(roomId, { kind: "unread" }),
        [enqueueAction],
    );

    const removeRoom = useCallback(
        (roomId: string) => {
            removeRoomInternal(roomId);
        },
        [removeRoomInternal],
    );

    const isRoomMuted = useCallback(
        (roomId: string) => {
            const record = recordsRef.current.find(
                (item) => item.roomId === roomId,
            );
            if (!record) return false;
            const projected = projectConversationState(
                record.confirmed,
                queue.getPending(roomId),
            );
            return projected.preferences.muted;
        },
        [queue],
    );

    useEffect(() => {
        tRef.current = t;
    }, [t]);

    useEffect(() => {
        startFetchRef.current = startFetch;
    }, [startFetch]);

    useEffect(() => {
        mountedRef.current = true;
        const generation = generationRef.current;
        return () => {
            mountedRef.current = false;
            if (generationRef.current === generation) {
                generationRef.current += 1;
            }
            clearScheduledRefetch();
            queue.cancelAll();
        };
    }, [clearScheduledRefetch, queue]);

    useEffect(() => {
        if (initialLoadRef.current) return;
        initialLoadRef.current = true;
        void startFetch({ background: false });
        return () => {
            initialLoadRef.current = false;
        };
    }, [startFetch]);

    useEffect(() => {
        if (authKeyRef.current === authKey) return;
        authKeyRef.current = authKey;
        const scopeChanged = previousScopeRef.current !== scope;
        previousScopeRef.current = scope;
        scopeRef.current = scope;
        userIdRef.current = userId;
        generationRef.current += 1;
        clearScheduledRefetch();
        repairAllowedRef.current = true;
        queue.cancelAll();
        dedupeRef.current.clearAll();
        messageDeltaSeqRef.current = 0;
        roomDeltaSeqRef.current.clear();
        unreconciledDeltaRoomsRef.current.clear();
        removedRoomTombstonesRef.current.clear();

        let cached: NormalizedConversationRecord[] | null = null;
        if (scopeChanged) {
            const raw = getCacheEntry<unknown>(scope, ROOMS_CACHE_KEY)?.data;
            cached = parseRoomsCache(raw);
            if (cached !== null) {
                setCacheEntry(
                    scope,
                    ROOMS_CACHE_KEY,
                    serializeRoomsCache(cached),
                );
            }
        } else {
            removeCacheEntry(scope, ROOMS_CACHE_KEY);
        }

        loadedRef.current = cached !== null;
        recordsRef.current = cached ?? [];
        activeRoomRef.current = null;
        setActiveAuthKey(authKey);
        if (mountedRef.current) {
            setRecords(cached ?? []);
            setQueueVersion((version) => version + 1);
            setRoomsLoading(cached === null);
            setRoomsError(null);
            setActiveRoomState(null);
        }
        void startFetch({ background: false });
    }, [
        authKey,
        clearScheduledRefetch,
        queue,
        scope,
        startFetch,
        userId,
    ]);

    useEffect(() => {
        if (initialCacheMigratedRef.current) return;
        initialCacheMigratedRef.current = true;
        if (initialCache === null) return;
        setCacheEntry(
            scope,
            ROOMS_CACHE_KEY,
            serializeRoomsCache(initialCache),
        );
    }, [initialCache, scope]);

    useEffect(() => {
        if (!socket || !userId) return;
        const handlerGeneration = generationRef.current;
        const isStale = () => handlerGeneration !== generationRef.current;
        const onConversationUpdated = (payload: unknown) => {
            if (isStale()) return;
            handleConversationUpdated(payload);
        };
        const onConversationMessage = (payload: unknown) => {
            if (isStale()) return;
            handleConversationMessage(payload);
        };
        const onConversationRemoved = (payload: unknown) => {
            if (isStale()) return;
            handleConversationRemoved(payload);
        };
        const onRoomUpdated = (updatedRoom: unknown) => {
            if (isStale()) return;
            if (!isRecord(updatedRoom)) return;
            updateRoom(updatedRoom as unknown as Room);
        };
        const onRoomDeleted = (roomId: unknown) => {
            if (isStale()) return;
            handleRoomDeleted(roomId);
        };

        socket.on("conversation:updated", onConversationUpdated);
        socket.on("conversation:message", onConversationMessage);
        socket.on("conversation:removed", onConversationRemoved);
        socket.on("room_updated", onRoomUpdated);
        socket.on("room_deleted", onRoomDeleted);

        return () => {
            socket.off("conversation:updated", onConversationUpdated);
            socket.off("conversation:message", onConversationMessage);
            socket.off("conversation:removed", onConversationRemoved);
            socket.off("room_updated", onRoomUpdated);
            socket.off("room_deleted", onRoomDeleted);
        };
    }, [
        authKey,
        handleConversationMessage,
        handleConversationRemoved,
        handleConversationUpdated,
        handleRoomDeleted,
        socket,
        updateRoom,
        userId,
    ]);

    useEffect(() => {
        const wasConnected = previousConnectedRef.current;
        previousConnectedRef.current = connected;
        if (!connected || wasConnected) return;
        if (firstConnectRef.current) {
            firstConnectRef.current = false;
            return;
        }
        scheduleRefetch("trigger");
    }, [connected, scheduleRefetch]);

    useEffect(() => {
        const handleOnline = () => scheduleRefetch("trigger");
        const handleFocus = () => scheduleRefetch("trigger");
        const handleVisibility = () => {
            if (
                document.hidden ||
                document.visibilityState === "hidden"
            ) {
                return;
            }
            scheduleRefetch("trigger");
        };

        window.addEventListener("online", handleOnline);
        window.addEventListener("focus", handleFocus);
        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("focus", handleFocus);
            document.removeEventListener(
                "visibilitychange",
                handleVisibility,
            );
        };
    }, [scheduleRefetch]);

    const authReady = activeAuthKey === authKey;
    const rooms = useMemo(() => {
        if (!authReady) return [];
        void queueVersion;
        const pendingByRoom = queue.getAllPending();
        return records.map((record) =>
            projectNormalizedRoom(
                projectConversationRecord(
                    record,
                    pendingByRoom[record.roomId] ?? [],
                ),
            ),
        );
    }, [authReady, queue, queueVersion, records]);

    const unreadCounts = useMemo(
        () => selectUnreadCountMap(rooms),
        [rooms],
    );
    const mentionUnreadCounts = useMemo(
        () => selectMentionUnreadCountMap(rooms),
        [rooms],
    );
    const totalUnread = useMemo(
        () => selectTotalUnread(rooms),
        [rooms],
    );
    const sections = useMemo(
        () => selectConversationSections(rooms),
        [rooms],
    );
    const archivedUnreadHint = useMemo(
        () => selectArchivedUnreadHint(rooms),
        [rooms],
    );

    const value = useMemo(
        () => ({
            rooms,
            roomsLoading: authReady ? roomsLoading : true,
            roomsError: authReady ? roomsError : null,
            activeRoom: authReady ? activeRoom : null,
            unreadCounts,
            mentionUnreadCounts,
            totalUnread,
            sections,
            archivedUnreadHint,
            loadRooms,
            setActiveRoom,
            requestRoomRead,
            setRoomPreferences,
            markRoomUnread,
            removeRoom,
            updateRoom,
            isRoomMuted,
        }),
        [
            rooms,
            authReady,
            roomsLoading,
            roomsError,
            activeRoom,
            unreadCounts,
            mentionUnreadCounts,
            totalUnread,
            sections,
            archivedUnreadHint,
            loadRooms,
            setActiveRoom,
            requestRoomRead,
            setRoomPreferences,
            markRoomUnread,
            removeRoom,
            updateRoom,
            isRoomMuted,
        ],
    );

    return (
        <RoomsContext.Provider value={value}>
            {children}
        </RoomsContext.Provider>
    );
}
