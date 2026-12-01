import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
    const [requests, setRequests] = useState<FriendRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const requestIdRef = useRef(0);
    const abortRef = useRef<AbortController | null>(null);

    const load = useCallback(async () => {
        const requestId = ++requestIdRef.current;
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setError(null);
        setLoading(true);

        try {
            const data = await getFriendRequests(direction, controller.signal);
            if (requestId !== requestIdRef.current) return;
            setRequests(data.requests);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;
            if (isAbortError(err)) return;
            setError(getErrorMessage(err, t("errors.load")));
        } finally {
            if (requestId === requestIdRef.current) setLoading(false);
        }
    }, [direction, t]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load();
    }, [load]);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    return { requests, loading, error, reload: load };
}