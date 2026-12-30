import { useEffect, useRef } from "react";
import type { ConversationMutationResult } from "./types";

interface UseConversationReadOnOpenOptions {
    roomId: string | null;
    requestRoomRead: (roomId: string) => Promise<ConversationMutationResult>;
    onError?: (error?: unknown) => void;
}

export function useConversationReadOnOpen({
    roomId,
    requestRoomRead,
    onError,
}: UseConversationReadOnOpenOptions): void {
    const lastActivationRoomRef = useRef<string | null>(null);
    const activationTokenRef = useRef(0);
    const mountedRef = useRef(true);
    const onErrorRef = useRef(onError);

    useEffect(() => {
        onErrorRef.current = onError;
    }, [onError]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!roomId) {
            lastActivationRoomRef.current = null;
            activationTokenRef.current += 1;
            return;
        }
        if (lastActivationRoomRef.current === roomId) return;
        lastActivationRoomRef.current = roomId;
        const activationToken = ++activationTokenRef.current;
        const reportError = () => {
            if (
                mountedRef.current &&
                activationTokenRef.current === activationToken
            ) {
                onErrorRef.current?.();
            }
        };

        let operation: Promise<ConversationMutationResult>;
        try {
            operation = requestRoomRead(roomId);
        } catch {
            reportError();
            return;
        }
        void Promise.resolve(operation).then(
            (result) => {
                if (!result?.ok && !result?.cancelled) reportError();
            },
            () => reportError(),
        );
    }, [requestRoomRead, roomId]);
}
