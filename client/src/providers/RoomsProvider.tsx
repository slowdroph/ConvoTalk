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
import { useAuth } from "../hooks/useAuth";
import { useSocket } from "../hooks/useSocket";
import { useCacheScope } from "../hooks/useCacheScope";
import { getCacheEntry, setCacheEntry } from "../lib/dataCache";
import { RoomsContext } from "../contexts/RoomsContext";
import type { MentionNotificationPayload, Message, Room } from "../types";
import type { NormalizedConversationRecord } from "../features/chat/conversation/types";
import {
    extractRoomBaseFields,
    normalizeRoomList,
    parseRoomsCache,
    projectNormalizedRoom,
    serializeRoomsCache,
} from "../features/chat/conversation/normalize";
import {
    selectArchivedUnreadHint,
    selectConversationSections,
    selectMentionUnreadCountMap,
    selectTotalUnread,
    selectUnreadCountMap,
} from "../features/chat/conversation/selectors";

const ROOMS_CACHE_KEY = "rooms";

export function RoomsProvider({ children }: { children: ReactNode }) {
    const { t } = useTranslation("chat");
    const { user } = useAuth();
    const { socket, connected } = useSocket();
    const scope = useCacheScope();
    const [initialCache] = useState<NormalizedConversationRecord[] | null>(
        () =>
            parseRoomsCache(
                getCacheEntry<unknown>(scope, ROOMS_CACHE_KEY)?.data,
            ),
    );
    const [records, setRecords] = useState<NormalizedConversationRecord[]>(
        () => initialCache ?? [],
    );
    const [activeRoom, setActiveRoomState] = useState<string | null>(null);
    const [roomsLoading, setRoomsLoading] = useState(initialCache === null);
    const [roomsError, setRoomsError] = useState<string | null>(null);

    const recordsRef = useRef<NormalizedConversationRecord[]>(records);
    const activeRoomRef = useRef<string | null>(null);
    const initialLoadRef = useRef(false);
    const firstConnectRef = useRef(true);
    const loadedRef = useRef(initialCache !== null);
    const initialCacheMigratedRef = useRef(false);

    useEffect(() => {
        recordsRef.current = records;
    }, [records]);

    useEffect(() => {
        activeRoomRef.current = activeRoom;
    }, [activeRoom]);

    useEffect(() => {
        if (initialCacheMigratedRef.current) return;
        initialCacheMigratedRef.current = true;
        if (initialCache === null) return;
        setCacheEntry(scope, ROOMS_CACHE_KEY, serializeRoomsCache(initialCache));
    }, [initialCache, scope]);

    const rooms = useMemo(
        () => records.map(projectNormalizedRoom),
        [records],
    );
    const unreadCounts = useMemo(() => selectUnreadCountMap(rooms), [rooms]);
    const mentionUnreadCounts = useMemo(
        () => selectMentionUnreadCountMap(rooms),
        [rooms],
    );
    const totalUnread = useMemo(() => selectTotalUnread(rooms), [rooms]);
    const sections = useMemo(
        () => selectConversationSections(rooms),
        [rooms],
    );
    const archivedUnreadHint = useMemo(
        () => selectArchivedUnreadHint(rooms),
        [rooms],
    );

    const loadRooms = useCallback(async (): Promise<Room[] | null> => {
        setRoomsError(null);
        if (!loadedRef.current) setRoomsLoading(true);
        try {
            const { data } = await api.get<unknown>("/rooms");
            const nextRecords = normalizeRoomList(data);
            if (
                !nextRecords ||
                !Array.isArray(data) ||
                nextRecords.length !== data.length
            ) {
                throw new Error("Invalid rooms response");
            }
            loadedRef.current = true;
            recordsRef.current = nextRecords;
            setRecords(nextRecords);
            setCacheEntry(
                scope,
                ROOMS_CACHE_KEY,
                serializeRoomsCache(nextRecords),
            );
            return nextRecords.map(projectNormalizedRoom);
        } catch {
            if (!loadedRef.current) {
                setRoomsError(t("sidebar.roomsLoadError"));
            }
            return null;
        } finally {
            setRoomsLoading(false);
        }
    }, [scope, t]);

    const setActiveRoom = useCallback((roomId: string | null) => {
        setActiveRoomState(roomId);
    }, []);

    const markRoomRead = useCallback((roomId: string) => {
        setRecords((prev) =>
            prev.map((record) =>
                record.roomId === roomId
                    ? {
                          ...record,
                          confirmed: {
                              ...record.confirmed,
                              unreadCount: 0,
                              mentionUnreadCount: 0,
                          },
                      }
                    : record,
            ),
        );
    }, []);

    const removeRoom = useCallback((roomId: string) => {
        const remaining = recordsRef.current.filter(
            (record) => record.roomId !== roomId,
        );
        recordsRef.current = remaining;
        setRecords(remaining);
        setActiveRoomState((current) =>
            current === roomId ? (remaining[0]?.roomId ?? null) : current,
        );
    }, []);

    const updateRoom = useCallback((room: Room) => {
        const incomingBase = extractRoomBaseFields(room);
        if (!incomingBase) return;
        setRecords((prev) =>
            prev.map((record) =>
                record.roomId === incomingBase._id
                    ? {
                          ...record,
                          base: { ...record.base, ...incomingBase },
                      }
                    : record,
            ),
        );
    }, []);

    const isRoomMuted = useCallback((roomId: string) => {
        const record = recordsRef.current.find(
            (item) => item.roomId === roomId,
        );
        return record?.confirmed.preferences.muted ?? false;
    }, []);

    useEffect(() => {
        if (initialLoadRef.current) return;
        initialLoadRef.current = true;
        void loadRooms();
    }, [loadRooms]);

    useEffect(() => {
        if (!connected) return;
        if (firstConnectRef.current) {
            firstConnectRef.current = false;
            return;
        }
        void loadRooms();
    }, [connected, loadRooms]);

    useEffect(() => {
        if (!socket) return;

        const handleRoomDeleted = (roomId: string) => {
            removeRoom(roomId);
        };
        const handleRoomUpdated = (updatedRoom: Room) => {
            if (!updatedRoom?._id) return;
            updateRoom(updatedRoom);
        };

        socket.on("room_deleted", handleRoomDeleted);
        socket.on("room_updated", handleRoomUpdated);

        return () => {
            socket.off("room_deleted", handleRoomDeleted);
            socket.off("room_updated", handleRoomUpdated);
        };
    }, [socket, removeRoom, updateRoom]);

    useEffect(() => {
        if (!socket || !user) return;

        const handleMessage = (message: Message) => {
            if (message.type === "system") return;
            if (message.sender && message.sender._id === user._id) return;
            if (message.room === activeRoomRef.current) return;
            setRecords((prev) =>
                prev.map((record) =>
                    record.roomId === message.room
                        ? {
                              ...record,
                              confirmed: {
                                  ...record.confirmed,
                                  unreadCount:
                                      record.confirmed.unreadCount + 1,
                              },
                          }
                        : record,
                ),
            );
        };

        const handleMention = (payload: MentionNotificationPayload) => {
            if (payload.roomId === activeRoomRef.current) return;
            setRecords((prev) =>
                prev.map((record) =>
                    record.roomId === payload.roomId
                        ? {
                              ...record,
                              confirmed: {
                                  ...record.confirmed,
                                  mentionUnreadCount:
                                      record.confirmed.mentionUnreadCount + 1,
                              },
                          }
                        : record,
                ),
            );
        };

        socket.on("message", handleMessage);
        socket.on("mention:new", handleMention);

        return () => {
            socket.off("message", handleMessage);
            socket.off("mention:new", handleMention);
        };
    }, [socket, user]);

    const value = useMemo(
        () => ({
            rooms,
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
            markRoomRead,
            removeRoom,
            updateRoom,
            isRoomMuted,
        }),
        [
            rooms,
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
            markRoomRead,
            removeRoom,
            updateRoom,
            isRoomMuted,
        ],
    );

    return (
        <RoomsContext.Provider value={value}>{children}</RoomsContext.Provider>
    );
}
