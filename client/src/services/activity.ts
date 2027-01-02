import api from "./api";
import type {
    ActivityPagePayload,
    ActivityReadPayload,
    ActivityUnreadCountPayload,
} from "../types";
import type { ActivityReadInput } from "../features/activity/types";

export type ActivityFilter = "all" | "unread";

export interface ActivityListParams {
    limit?: number;
    filter?: ActivityFilter;
    cursor?: string;
}

export async function getActivity(
    params: ActivityListParams = {},
    signal?: AbortSignal,
): Promise<ActivityPagePayload> {
    const { data } = await api.get<ActivityPagePayload>("/activity", {
        params,
        signal,
    });
    return data;
}

export async function getActivityUnreadCount(
    signal?: AbortSignal,
): Promise<ActivityUnreadCountPayload> {
    const { data } = await api.get<ActivityUnreadCountPayload>(
        "/activity/unread-count",
        { signal },
    );
    return data;
}

export async function markActivityRead(
    input: ActivityReadInput,
    signal?: AbortSignal,
): Promise<ActivityReadPayload> {
    const { data } = await api.post<ActivityReadPayload>(
        "/activity/read",
        input,
        { signal },
    );
    return data;
}

export async function markAllActivityRead(): Promise<ActivityReadPayload> {
    return markActivityRead({ all: true });
}
