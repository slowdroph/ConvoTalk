import api from "../../../services/api";
import type {
    JoinPublicGroupResult,
    PublicGroupPreview,
    PublicGroupsPage,
    Room,
} from "../../../types";
import type { PublicGroupsRequestQuery } from "../utils";

export async function getPublicGroups(
    params: PublicGroupsRequestQuery,
    signal?: AbortSignal,
): Promise<PublicGroupsPage> {
    const { data } = await api.get<PublicGroupsPage>("/rooms/public", {
        params,
        signal,
    });
    return data;
}

export async function getPublicGroupPreview(
    groupId: string,
    signal?: AbortSignal,
): Promise<PublicGroupPreview> {
    const { data } = await api.get<PublicGroupPreview>(
        `/rooms/public/${groupId}`,
        { signal },
    );
    return data;
}

export async function joinPublicGroup(
    groupId: string,
): Promise<JoinPublicGroupResult> {
    const { data } = await api.post<JoinPublicGroupResult>(
        `/rooms/${groupId}/join`,
    );
    return data;
}

export interface CreateGroupInput {
    name: string;
    description: string;
    participantIds: string[];
    visibility: "private" | "public";
    interests: string[];
}

export async function createGroup(input: CreateGroupInput): Promise<Room> {
    const { data } = await api.post<Room>("/rooms/group", input);
    return data;
}

export async function uploadGroupAvatar(
    groupId: string,
    file: File,
): Promise<void> {
    const formData = new FormData();
    formData.append("avatar", file);
    await api.put(`/rooms/${groupId}/avatar`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
    });
}
