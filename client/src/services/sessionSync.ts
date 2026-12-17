export type SessionChangeReason =
    | "login"
    | "register"
    | "logout"
    | "force_logout";

export interface SessionChange {
    id: string;
    reason: SessionChangeReason;
    userId: string | null;
    at: number;
}

const STORAGE_KEY = "chat_session_change";
const CHANNEL_NAME = "convo-talk-session";
const deliveredIds = new Set<string>();
const listeners = new Set<(change: SessionChange) => void>();

let channel: BroadcastChannel | null = null;
let storageListenerAttached = false;

function createId(): string {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isSessionChange(value: unknown): value is SessionChange {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Partial<SessionChange>;
    return (
        typeof candidate.id === "string" &&
        typeof candidate.reason === "string" &&
        typeof candidate.at === "number"
    );
}

function deliver(change: SessionChange): void {
    if (deliveredIds.has(change.id)) return;
    deliveredIds.add(change.id);
    if (deliveredIds.size > 50) {
        const oldest = deliveredIds.values().next().value;
        if (oldest) deliveredIds.delete(oldest);
    }
    for (const listener of listeners) listener(change);
}

function handleStorageEvent(event: StorageEvent): void {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
        const parsed: unknown = JSON.parse(event.newValue);
        if (isSessionChange(parsed)) deliver(parsed);
    } catch {
        // Ignore malformed cross-tab payloads.
    }
}

function ensureTransport(): void {
    if (typeof window === "undefined") return;
    if (!storageListenerAttached) {
        window.addEventListener("storage", handleStorageEvent);
        storageListenerAttached = true;
    }
    if (
        !channel &&
        typeof BroadcastChannel !== "undefined"
    ) {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (event) => {
            if (isSessionChange(event.data)) deliver(event.data);
        };
    }
}

export function publishSessionChange(
    reason: SessionChangeReason,
    userId: string | null = null,
): void {
    if (typeof window === "undefined") return;
    const change: SessionChange = {
        id: createId(),
        reason,
        userId,
        at: Date.now(),
    };
    deliveredIds.add(change.id);
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(change));
    } catch {
        // BroadcastChannel can still deliver when storage is unavailable.
    }
    ensureTransport();
    channel?.postMessage(change);
}

export function subscribeSessionChanges(
    listener: (change: SessionChange) => void,
): () => void {
    ensureTransport();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (listeners.size > 0 || typeof window === "undefined") return;
        window.removeEventListener("storage", handleStorageEvent);
        storageListenerAttached = false;
        channel?.close();
        channel = null;
    };
}

export function resetSessionSyncForTests(): void {
    deliveredIds.clear();
    listeners.clear();
    if (typeof window !== "undefined" && storageListenerAttached) {
        window.removeEventListener("storage", handleStorageEvent);
    }
    storageListenerAttached = false;
    channel?.close();
    channel = null;
}
