import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import type { Socket } from "socket.io-client";
import {
    ActivityContext,
    type ActivityContextType,
} from "../contexts/ActivityContext";
import { useAuth } from "../hooks/useAuth";
import { useSocket } from "../hooks/useSocket";
import {
    getActivityUnreadCount,
    markActivityRead as markActivityReadRequest,
    markAllActivityRead as markAllActivityReadRequest,
} from "../services/activity";
import type {
    ActivityItemPayload,
    ActivityReadPayload,
    ActivityUnreadCountPayload,
} from "../types";
import type {
    ActivityCountSnapshot,
    ActivityCountStatus,
    ActivityProviderEvent,
    ActivityProviderListener,
    ActivityReadInput,
} from "../features/activity/types";

const MAX_SEEN_ACTIVITY_IDS = 500;

interface ActivityCountState {
    unreadCount: number | null;
    unreadCountComplete: boolean;
    countStatus: ActivityCountStatus;
}

const INITIAL_COUNT_STATE: ActivityCountState = {
    unreadCount: null,
    unreadCountComplete: false,
    countStatus: "loading",
};

interface CountRequest {
    seq: number;
    epoch: number;
    authGeneration: number;
    userId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidCountSnapshot(
    value: unknown,
): value is ActivityUnreadCountPayload {
    if (!isRecord(value)) return false;
    return (
        typeof value.unreadCount === "number" &&
        Number.isFinite(value.unreadCount) &&
        value.unreadCount >= 0 &&
        typeof value.unreadCountComplete === "boolean"
    );
}

function isActivityItemPayload(value: unknown): value is ActivityItemPayload {
    return (
        isRecord(value) &&
        typeof value.id === "string" &&
        value.id.length > 0
    );
}

function isActivityReadPayload(value: unknown): value is ActivityReadPayload {
    if (!isRecord(value)) return false;
    const idsValid =
        value.ids === undefined ||
        (Array.isArray(value.ids) &&
            value.ids.every((id) => typeof id === "string"));
    const throughValid =
        value.through === undefined || typeof value.through === "string";
    if (!idsValid || !throughValid) return false;
    return Array.isArray(value.ids) || typeof value.through === "string";
}

class ActivityCountEngine {
    private onState: (state: ActivityCountState) => void;
    private state: ActivityCountState = { ...INITIAL_COUNT_STATE };
    private mounted = true;
    private userId: string | null = null;
    private sessionInitialized = false;
    private authGeneration = 0;
    private epoch = 0;
    private requestSeq = 0;
    private inFlight: CountRequest | null = null;
    private pendingFollowUp = false;
    private seenIds = new Set<string>();
    private readIds = new Set<string>();
    private readThroughMs: number | null = null;
    private listeners = new Set<ActivityProviderListener>();

    constructor(onState: (state: ActivityCountState) => void) {
        this.onState = onState;
    }

    setMounted(value: boolean): void {
        this.mounted = value;
    }

    setSession(userId: string | null): void {
        if (this.sessionInitialized && this.userId === userId) return;
        const hadSession = this.sessionInitialized;
        const previousUserId = this.userId;
        this.sessionInitialized = true;
        this.userId = userId;
        this.authGeneration += 1;
        this.epoch += 1;
        this.inFlight = null;
        this.pendingFollowUp = false;
        this.seenIds.clear();
        this.readIds.clear();
        this.readThroughMs = null;
        if (hadSession && previousUserId !== userId) {
            this.listeners.clear();
        }
        this.commitState({ ...INITIAL_COUNT_STATE });
        if (userId !== null) {
            this.startReconciliation(true);
        }
    }

    private isActiveSession(): boolean {
        return this.mounted && this.userId !== null;
    }

    private isSameSession(
        authGeneration: number,
        userId: string | null,
    ): boolean {
        return (
            this.mounted &&
            this.userId !== null &&
            this.userId === userId &&
            this.authGeneration === authGeneration
        );
    }

    private commitState(next: ActivityCountState): void {
        this.state = next;
        if (this.mounted) {
            this.onState(next);
        }
    }

    private markReconciling(): void {
        if (!this.isActiveSession()) return;
        if (this.state.countStatus === "reconciling") return;
        this.commitState({ ...this.state, countStatus: "reconciling" });
    }

    private startReconciliation(initial: boolean): void {
        if (!this.isActiveSession() || this.userId === null) return;
        if (this.inFlight) {
            this.pendingFollowUp = true;
            return;
        }
        if (!initial && this.state.countStatus !== "loading") {
            this.markReconciling();
        }
        const request: CountRequest = {
            seq: this.requestSeq + 1,
            epoch: this.epoch,
            authGeneration: this.authGeneration,
            userId: this.userId,
        };
        this.requestSeq = request.seq;
        this.inFlight = request;
        void this.runCountRequest(request);
    }

    private async runCountRequest(request: CountRequest): Promise<void> {
        let snapshot: ActivityUnreadCountPayload;
        try {
            snapshot = await getActivityUnreadCount();
        } catch {
            this.handleCountFailure(request);
            return;
        }
        this.handleCountSuccess(request, snapshot);
    }

    private isCurrentRequest(request: CountRequest): boolean {
        return (
            this.inFlight === request &&
            this.mounted &&
            this.userId === request.userId &&
            this.authGeneration === request.authGeneration &&
            this.requestSeq === request.seq
        );
    }

    private handleCountSuccess(
        request: CountRequest,
        payload: unknown,
    ): void {
        if (!this.isCurrentRequest(request)) return;
        this.inFlight = null;
        if (!isValidCountSnapshot(payload)) {
            this.applyCountFailure(request);
            return;
        }
        const epochMatches = this.epoch === request.epoch;
        if (!epochMatches || this.pendingFollowUp) {
            if (this.pendingFollowUp) {
                this.pendingFollowUp = false;
                this.startReconciliation(false);
            }
            return;
        }
        this.commitState({
            unreadCount: payload.unreadCount,
            unreadCountComplete: payload.unreadCountComplete,
            countStatus: "confirmed",
        });
        this.epoch += 1;
    }

    private handleCountFailure(request: CountRequest): void {
        if (!this.isCurrentRequest(request)) return;
        this.inFlight = null;
        this.applyCountFailure(request);
    }

    private applyCountFailure(request: CountRequest): void {
        const epochMatches = this.epoch === request.epoch;
        const hadPending = this.pendingFollowUp;
        if (!epochMatches && !hadPending) return;
        this.pendingFollowUp = false;
        this.commitState({ ...this.state, countStatus: "stale" });
    }

    private invalidateCount(): void {
        if (!this.isActiveSession()) return;
        this.epoch += 1;
        this.markReconciling();
        this.scheduleReconciliation();
    }

    private scheduleReconciliation(): void {
        if (!this.isActiveSession()) return;
        if (this.inFlight) {
            this.pendingFollowUp = true;
            return;
        }
        this.startReconciliation(false);
    }

    triggerReconciliation(): void {
        if (!this.isActiveSession()) return;
        if (this.inFlight) {
            this.pendingFollowUp = true;
            this.markReconciling();
            return;
        }
        if (this.state.countStatus !== "loading") {
            this.markReconciling();
        }
        this.startReconciliation(false);
    }

    private beginLocalReadMutation(): void {
        if (!this.isActiveSession()) return;
        this.epoch += 1;
        this.markReconciling();
        if (this.inFlight) {
            this.pendingFollowUp = true;
        }
    }

    handleActivityNew(payload: unknown): void {
        if (!this.isActiveSession() || !isActivityItemPayload(payload)) {
            return;
        }
        if (this.seenIds.has(payload.id)) return;
        this.seenIds.add(payload.id);
        while (this.seenIds.size > MAX_SEEN_ACTIVITY_IDS) {
            const oldest = this.seenIds.values().next().value;
            if (oldest === undefined) break;
            this.seenIds.delete(oldest);
        }
        this.emit({ kind: "item", item: payload });
        this.invalidateCount();
    }

    handleActivityRead(payload: unknown): void {
        if (!this.isActiveSession() || !isActivityReadPayload(payload)) {
            return;
        }
        this.applyReadMarkers(payload);
        this.emit({ kind: "read", payload });
        this.invalidateCount();
    }

    private applyReadMarkers(payload: ActivityReadPayload): void {
        if (Array.isArray(payload.ids)) {
            for (const id of payload.ids) {
                this.readIds.add(id);
            }
        }
        if (typeof payload.through === "string") {
            const throughMs = Date.parse(payload.through);
            if (
                !Number.isNaN(throughMs) &&
                (this.readThroughMs === null ||
                    throughMs > this.readThroughMs)
            ) {
                this.readThroughMs = throughMs;
            }
        }
    }

    async markActivityRead(
        input: ActivityReadInput,
    ): Promise<ActivityReadPayload> {
        return this.runReadMutation(() => markActivityReadRequest(input));
    }

    async markAllActivityRead(): Promise<ActivityReadPayload> {
        return this.runReadMutation(() => markAllActivityReadRequest());
    }

    private async runReadMutation(
        request: () => Promise<ActivityReadPayload>,
    ): Promise<ActivityReadPayload> {
        if (!this.isActiveSession()) {
            throw new Error("Activity session is not active");
        }
        const authGeneration = this.authGeneration;
        const userId = this.userId;
        this.beginLocalReadMutation();
        try {
            const payload = await request();
            if (!this.isSameSession(authGeneration, userId)) {
                return payload;
            }
            if (isActivityReadPayload(payload)) {
                this.applyReadMarkers(payload);
                this.emit({ kind: "read", payload });
            }
            this.invalidateCount();
            return payload;
        } catch (error) {
            if (this.isSameSession(authGeneration, userId)) {
                this.invalidateCount();
            }
            throw error;
        }
    }

    subscribe(listener: ActivityProviderListener): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    private emit(event: ActivityProviderEvent): void {
        for (const listener of [...this.listeners]) {
            listener(event);
        }
    }

    captureListCountToken(): number {
        return this.epoch;
    }

    applyListCountSnapshot(
        token: number,
        snapshot: ActivityCountSnapshot,
    ): boolean {
        if (!this.isActiveSession()) return false;
        if (!isValidCountSnapshot(snapshot) || token !== this.epoch) {
            this.markReconciling();
            this.scheduleReconciliation();
            return false;
        }
        this.commitState({
            unreadCount: snapshot.unreadCount,
            unreadCountComplete: snapshot.unreadCountComplete,
            countStatus: this.pendingFollowUp ? "reconciling" : "confirmed",
        });
        this.epoch += 1;
        return true;
    }
}

export function ActivityProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const { socket, connected } = useSocket();
    const userId = user?._id ?? null;
    const [countState, setCountState] =
        useState<ActivityCountState>(INITIAL_COUNT_STATE);
    const [engine] = useState(
        () => new ActivityCountEngine((next) => setCountState(next)),
    );

    useEffect(() => {
        engine.setMounted(true);
        return () => {
            engine.setMounted(false);
        };
    }, [engine]);

    useEffect(() => {
        engine.setSession(userId);
    }, [engine, userId]);

    const activeSocketRef = useRef<Socket | null>(null);
    useEffect(() => {
        if (!socket || !userId) return;
        activeSocketRef.current = socket;
        const onActivityNew = (payload: unknown) => {
            if (activeSocketRef.current !== socket) return;
            engine.handleActivityNew(payload);
        };
        const onActivityRead = (payload: unknown) => {
            if (activeSocketRef.current !== socket) return;
            engine.handleActivityRead(payload);
        };
        socket.on("activity:new", onActivityNew);
        socket.on("activity:read", onActivityRead);
        return () => {
            socket.off("activity:new", onActivityNew);
            socket.off("activity:read", onActivityRead);
            if (activeSocketRef.current === socket) {
                activeSocketRef.current = null;
            }
        };
    }, [engine, socket, userId]);

    const previousConnectedRef = useRef(connected);
    const firstConnectRef = useRef(!connected);
    const connectedSessionRef = useRef(userId);
    useEffect(() => {
        if (connectedSessionRef.current !== userId) {
            connectedSessionRef.current = userId;
            previousConnectedRef.current = connected;
            firstConnectRef.current = !connected;
            return;
        }
        const wasConnected = previousConnectedRef.current;
        previousConnectedRef.current = connected;
        if (!connected || wasConnected) return;
        if (firstConnectRef.current) {
            firstConnectRef.current = false;
            return;
        }
        engine.triggerReconciliation();
    }, [connected, engine, userId]);

    useEffect(() => {
        if (!userId) return;
        const handleRecovery = () => engine.triggerReconciliation();
        const handleVisibility = () => {
            if (document.hidden || document.visibilityState === "hidden") {
                return;
            }
            handleRecovery();
        };
        window.addEventListener("online", handleRecovery);
        window.addEventListener("focus", handleRecovery);
        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            window.removeEventListener("online", handleRecovery);
            window.removeEventListener("focus", handleRecovery);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [engine, userId]);

    const subscribe = useCallback(
        (listener: ActivityProviderListener) => engine.subscribe(listener),
        [engine],
    );
    const refreshCount = useCallback(
        () => engine.triggerReconciliation(),
        [engine],
    );
    const markActivityRead = useCallback(
        (input: ActivityReadInput) => engine.markActivityRead(input),
        [engine],
    );
    const markAllActivityRead = useCallback(
        () => engine.markAllActivityRead(),
        [engine],
    );
    const captureListCountToken = useCallback(
        () => engine.captureListCountToken(),
        [engine],
    );
    const applyListCountSnapshot = useCallback(
        (token: number, snapshot: ActivityCountSnapshot) =>
            engine.applyListCountSnapshot(token, snapshot),
        [engine],
    );

    const value = useMemo<ActivityContextType>(
        () => ({
            unreadCount: countState.unreadCount,
            unreadCountComplete: countState.unreadCountComplete,
            countStatus: countState.countStatus,
            subscribe,
            refreshCount,
            markActivityRead,
            markAllActivityRead,
            captureListCountToken,
            applyListCountSnapshot,
        }),
        [
            countState.unreadCount,
            countState.unreadCountComplete,
            countState.countStatus,
            subscribe,
            refreshCount,
            markActivityRead,
            markAllActivityRead,
            captureListCountToken,
            applyListCountSnapshot,
        ],
    );

    return (
        <ActivityContext.Provider value={value}>
            {children}
        </ActivityContext.Provider>
    );
}
