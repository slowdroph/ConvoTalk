import type {
    ActivityItemPayload,
    ActivityReadPayload,
    ActivityUnreadCountPayload,
} from "../../types";

export type ActivityCountSnapshot = Pick<
    ActivityUnreadCountPayload,
    "unreadCount" | "unreadCountComplete"
>;

export type ActivityCountStatus =
    | "loading"
    | "confirmed"
    | "reconciling"
    | "stale";

export type ActivityProviderEvent =
    | { kind: "item"; item: ActivityItemPayload }
    | { kind: "read"; payload: ActivityReadPayload };

export type ActivityProviderListener = (event: ActivityProviderEvent) => void;

export type ActivityReadInput = { ids: string[] } | { all: true };
