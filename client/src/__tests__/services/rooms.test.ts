import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../services/api";
import {
    deleteConversation,
    leaveConversation,
    markConversationRead,
    markConversationUnread,
    updateConversationPreferences,
} from "../../services/rooms";
import type {
    ConversationStatePayload,
    Room,
} from "../../types";

vi.mock("../../services/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}));

const patchMock = vi.mocked(api.patch);
const postMock = vi.mocked(api.post);
const deleteMock = vi.mocked(api.delete);

const conversationState: ConversationStatePayload = {
    roomId: "r1",
    preferences: {
        pinned: true,
        muted: false,
        archived: false,
        markedUnread: false,
    },
    unreadCount: 2,
    mentionUnreadCount: 1,
    revision: 3,
};

const room: Room = {
    _id: "r1",
    name: "Grupo",
    description: "",
    type: "group",
    participants: [],
};

beforeEach(() => {
    vi.clearAllMocks();
});

describe("rooms conversation service", () => {
    it("atualiza preferências com PATCH e valores exatos", async () => {
        patchMock.mockResolvedValueOnce({ data: conversationState });

        const result = await updateConversationPreferences("r1", {
            pinned: true,
            archived: false,
        });

        expect(patchMock).toHaveBeenCalledWith("/rooms/r1/preferences", {
            pinned: true,
            archived: false,
        });
        expect(result).toEqual(conversationState);
    });

    it("marca a conversa como lida com POST", async () => {
        postMock.mockResolvedValueOnce({ data: conversationState });

        await expect(markConversationRead("r1")).resolves.toEqual(
            conversationState,
        );
        expect(postMock).toHaveBeenCalledWith("/rooms/r1/read");
    });

    it("marca a conversa como não lida com POST", async () => {
        postMock.mockResolvedValueOnce({ data: conversationState });

        await expect(markConversationUnread("r1")).resolves.toEqual(
            conversationState,
        );
        expect(postMock).toHaveBeenCalledWith("/rooms/r1/unread");
    });

    it("sai de um grupo com POST retornando a sala", async () => {
        postMock.mockResolvedValueOnce({ data: room });

        await expect(leaveConversation("r1")).resolves.toEqual(room);
        expect(postMock).toHaveBeenCalledWith("/rooms/r1/leave");
    });

    it("exclui a conversa com DELETE retornando a mensagem do servidor", async () => {
        const response = { message: "Conversation deleted successfully." };
        deleteMock.mockResolvedValueOnce({ data: response });

        await expect(deleteConversation("r1")).resolves.toEqual(response);
        expect(deleteMock).toHaveBeenCalledWith("/rooms/r1");
    });

    it("propaga o envelope de erro existente sem transformar", async () => {
        const error = {
            response: {
                status: 403,
                data: {
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You are not a member of this conversation.",
                    },
                },
            },
        };

        patchMock.mockRejectedValueOnce(error);
        await expect(
            updateConversationPreferences("r1", { muted: true }),
        ).rejects.toBe(error);

        postMock.mockRejectedValueOnce(error);
        await expect(markConversationRead("r1")).rejects.toBe(error);

        postMock.mockRejectedValueOnce(error);
        await expect(markConversationUnread("r1")).rejects.toBe(error);

        postMock.mockRejectedValueOnce(error);
        await expect(leaveConversation("r1")).rejects.toBe(error);

        deleteMock.mockRejectedValueOnce(error);
        await expect(deleteConversation("r1")).rejects.toBe(error);
    });
});
