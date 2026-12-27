import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "../../services/api";
import {
    acceptFriendRequest,
    cancelFriendRequest,
    getFriendRequests,
    getFriends,
    getFriendshipState,
    getFriendshipStates,
    rejectFriendRequest,
    removeFriend,
    sendFriendRequest,
} from "../../services/friends";
import { createDirectRoom } from "../../services/rooms";

vi.mock("../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const getMock = vi.mocked(api.get);
const postMock = vi.mocked(api.post);
const deleteMock = vi.mocked(api.delete);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("serviços de amigos", () => {
    it("consulta listas e estados de amizade", async () => {
        const signal = new AbortController().signal;
        getMock.mockResolvedValueOnce({ data: { friends: [], total: 0 } });
        await getFriends({ q: "ana", limit: 10, before: "date", beforeId: "id" }, signal);
        expect(getMock).toHaveBeenLastCalledWith("/friends", {
            params: { q: "ana", limit: 10, before: "date", beforeId: "id" },
            signal,
        });

        getMock.mockResolvedValueOnce({ data: { requests: [] } });
        await getFriendRequests("incoming", signal);
        expect(getMock).toHaveBeenLastCalledWith("/friends/requests", {
            params: { direction: "incoming" },
            signal,
        });

        getMock.mockResolvedValueOnce({
            data: { states: { u1: { status: "none" } } },
        });
        await expect(getFriendshipStates(["u1", "u2"], signal)).resolves.toEqual(
            { u1: { status: "none" } },
        );
        expect(getMock).toHaveBeenLastCalledWith("/friends/states", {
            params: { ids: "u1,u2" },
            signal,
        });

        getMock.mockResolvedValueOnce({
            data: { friendship: { status: "friends" } },
        });
        await expect(getFriendshipState("u1")).resolves.toEqual({
            status: "friends",
        });
        expect(getMock).toHaveBeenLastCalledWith("/friends/u1/state");
    });

    it("envia, aceita, rejeita, cancela e remove amizades", async () => {
        postMock.mockResolvedValueOnce({
            data: { friendship: { status: "pending" } },
        });
        await expect(sendFriendRequest("u1")).resolves.toEqual({
            friendship: { status: "pending" },
        });
        expect(postMock).toHaveBeenLastCalledWith("/friends/requests", {
            userId: "u1",
        });

        postMock.mockResolvedValueOnce({
            data: { friendship: { status: "friends" } },
        });
        await expect(acceptFriendRequest("r1")).resolves.toEqual({
            friendship: { status: "friends" },
        });
        expect(postMock).toHaveBeenLastCalledWith(
            "/friends/requests/r1/accept",
        );

        postMock.mockResolvedValueOnce({ data: { removed: true } });
        await expect(rejectFriendRequest("r1")).resolves.toEqual({
            removed: true,
        });
        expect(postMock).toHaveBeenLastCalledWith(
            "/friends/requests/r1/reject",
        );

        deleteMock.mockResolvedValueOnce({ data: { removed: true } });
        await expect(cancelFriendRequest("r1")).resolves.toEqual({
            removed: true,
        });
        expect(deleteMock).toHaveBeenLastCalledWith("/friends/requests/r1");

        deleteMock.mockResolvedValueOnce({ data: { removed: true } });
        await expect(removeFriend("u1")).resolves.toEqual({ removed: true });
        expect(deleteMock).toHaveBeenLastCalledWith("/friends/u1");
    });
});

describe("serviços de salas", () => {
    it("cria sala direta para o usuário informado", async () => {
        postMock.mockResolvedValueOnce({ data: { _id: "room-1" } });
        await expect(createDirectRoom("u1")).resolves.toEqual({ _id: "room-1" });
        expect(postMock).toHaveBeenCalledWith("/rooms/direct", { userId: "u1" });
    });
});
