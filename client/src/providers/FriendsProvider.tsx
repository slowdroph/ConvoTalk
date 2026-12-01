import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSocket } from "../hooks/useSocket";
import { getFriendRequests } from "../services/friends";
import { FriendsContext } from "../contexts/FriendsContext";

export function FriendsProvider({ children }: { children: ReactNode }) {
    const { socket } = useSocket();
    const [incomingCount, setIncomingCount] = useState(0);
    const [version, setVersion] = useState(0);

    const refreshCounter = useCallback(() => {
        void getFriendRequests("incoming")
            .then((data) => setIncomingCount(data.requests.length))
            .catch(() => {});
    }, []);

    useEffect(() => {
        refreshCounter();
    }, [refreshCounter]);

    useEffect(() => {
        if (!socket) return;

        const onRequest = () => {
            setIncomingCount((count) => count + 1);
            setVersion((value) => value + 1);
        };
        const onAccepted = () => setVersion((value) => value + 1);
        const onRemoved = () => {
            setVersion((value) => value + 1);
            refreshCounter();
        };
        const onConnect = () => refreshCounter();

        socket.on("friend:request", onRequest);
        socket.on("friend:accepted", onAccepted);
        socket.on("friend:removed", onRemoved);
        socket.on("connect", onConnect);

        return () => {
            socket.off("friend:request", onRequest);
            socket.off("friend:accepted", onAccepted);
            socket.off("friend:removed", onRemoved);
            socket.off("connect", onConnect);
        };
    }, [socket, refreshCounter]);

    const value = useMemo(
        () => ({ incomingCount, version, refreshCounter }),
        [incomingCount, version, refreshCounter],
    );

    return (
        <FriendsContext.Provider value={value}>
            {children}
        </FriendsContext.Provider>
    );
}