import api from "./api";
import type {
    ConversationPreferencesPayload,
    ConversationStatePayload,
    Room,
} from "../types";

export type ConversationPreferencesPatch = Partial<
    Pick<ConversationPreferencesPayload, "pinned" | "muted" | "archived">
>;

export interface DeleteConversationResponse {
    message: string;
}

export async function createDirectRoom(userId: string): Promise<Room> {
    const { data } = await api.post<Room>("/rooms/direct", { userId });
    return data;
}

export async function updateConversationPreferences(
    roomId: string,
    patch: ConversationPreferencesPatch,
): Promise<ConversationStatePayload> {
    const { data } = await api.patch<ConversationStatePayload>(
        `/rooms/${roomId}/preferences`,
        patch,
    );
    return data;
}

export async function markConversationRead(
    roomId: string,
): Promise<ConversationStatePayload> {
    const { data } = await api.post<ConversationStatePayload>(
        `/rooms/${roomId}/read`,
    );
    return data;
}

export async function markConversationUnread(
    roomId: string,
): Promise<ConversationStatePayload> {
    const { data } = await api.post<ConversationStatePayload>(
        `/rooms/${roomId}/unread`,
    );
    return data;
}

export async function leaveConversation(roomId: string): Promise<Room> {
    const { data } = await api.post<Room>(`/rooms/${roomId}/leave`);
    return data;
}

export async function deleteConversation(
    roomId: string,
): Promise<DeleteConversationResponse> {
    const { data } = await api.delete<DeleteConversationResponse>(
        `/rooms/${roomId}`,
    );
    return data;
}
