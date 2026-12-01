import api from "./api";
import type {
    FriendList,
    FriendRequestList,
    FriendshipState,
    FriendshipStateMap,
} from "../types";

export interface FriendListParams {
    q?: string;
    limit?: number;
    before?: string;
    beforeId?: string;
}

export async function getFriends(
    params: FriendListParams,
    signal?: AbortSignal,
): Promise<FriendList> {
    const { data } = await api.get<FriendList>("/friends", { params, signal });
    return data;
}

export async function getFriendRequests(
    direction: "incoming" | "outgoing",
    signal?: AbortSignal,
): Promise<FriendRequestList> {
    const { data } = await api.get<FriendRequestList>("/friends/requests", {
        params: { direction },
        signal,
    });
    return data;
}

export async function sendFriendRequest(
    userId: string,
): Promise<{ friendship: FriendshipState }> {
    const { data } = await api.post<{ friendship: FriendshipState }>(
        "/friends/requests",
        { userId },
    );
    return data;
}

export async function acceptFriendRequest(
    requestId: string,
): Promise<{ friendship: FriendshipState }> {
    const { data } = await api.post<{ friendship: FriendshipState }>(
        `/friends/requests/${requestId}/accept`,
    );
    return data;
}

export async function rejectFriendRequest(
    requestId: string,
): Promise<{ removed: true }> {
    const { data } = await api.post<{ removed: true }>(
        `/friends/requests/${requestId}/reject`,
    );
    return data;
}

export async function cancelFriendRequest(
    requestId: string,
): Promise<{ removed: true }> {
    const { data } = await api.delete<{ removed: true }>(
        `/friends/requests/${requestId}`,
    );
    return data;
}

export async function removeFriend(
    userId: string,
): Promise<{ removed: true }> {
    const { data } = await api.delete<{ removed: true }>(`/friends/${userId}`);
    return data;
}

export async function getFriendshipStates(
    ids: string[],
    signal?: AbortSignal,
): Promise<FriendshipStateMap> {
    const { data } = await api.get<{ states: FriendshipStateMap }>(
        "/friends/states",
        { params: { ids: ids.join(",") }, signal },
    );
    return data.states;
}

export async function getFriendshipState(
    userId: string,
): Promise<FriendshipState> {
    const { data } = await api.get<{ friendship: FriendshipState }>(
        `/friends/${userId}/state`,
    );
    return data.friendship;
}