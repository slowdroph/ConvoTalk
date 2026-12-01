import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import FriendshipAction from "../../../features/friends/components/FriendshipAction";
import {
    acceptFriendRequest,
    removeFriend,
    sendFriendRequest,
} from "../../../services/friends";
import type { FriendshipState } from "../../../types";

vi.mock("../../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock("../../../services/friends", () => ({
    sendFriendRequest: vi.fn(),
    acceptFriendRequest: vi.fn(),
    cancelFriendRequest: vi.fn(),
    rejectFriendRequest: vi.fn(),
    removeFriend: vi.fn(),
    getFriends: vi.fn(),
    getFriendRequests: vi.fn(),
    getFriendshipState: vi.fn(),
    getFriendshipStates: vi.fn(),
}));

const sendMock = vi.mocked(sendFriendRequest);
const acceptMock = vi.mocked(acceptFriendRequest);
const removeMock = vi.mocked(removeFriend);

function renderAction(
    state: FriendshipState,
    onChange = vi.fn(),
) {
    render(
        <FriendshipAction state={state} userId="u2" onChange={onChange} />,
    );
    return { onChange };
}

describe("FriendshipAction", () => {
    beforeEach(() => {
        sendMock.mockReset();
        acceptMock.mockReset();
        removeMock.mockReset();
    });

    it("envia solicitação quando não há relação", async () => {
        sendMock.mockResolvedValue({
            friendship: { status: "pending", direction: "outgoing", requestId: "r1" },
        });
        const { onChange } = renderAction({ status: "none" });

        fireEvent.click(screen.getByRole("button", { name: "Adicionar amigo" }));

        await waitFor(() => expect(sendMock).toHaveBeenCalledWith("u2"));
        expect(onChange).toHaveBeenCalledWith({
            status: "pending",
            direction: "outgoing",
            requestId: "r1",
        });
    });

    it("aceita solicitação recebida", async () => {
        acceptMock.mockResolvedValue({
            friendship: { status: "accepted", friendSince: new Date().toISOString() },
        });
        const { onChange } = renderAction({
            status: "pending",
            direction: "incoming",
            requestId: "r1",
        });

        fireEvent.click(
            screen.getByRole("button", { name: "Aceitar solicitação" }),
        );

        await waitFor(() => expect(acceptMock).toHaveBeenCalledWith("r1"));
        expect(onChange).toHaveBeenCalledWith(
            expect.objectContaining({ status: "accepted" }),
        );
    });

    it("remove amizade existente", async () => {
        removeMock.mockResolvedValue({ removed: true });
        const { onChange } = renderAction({
            status: "accepted",
            friendSince: new Date().toISOString(),
        });

        fireEvent.click(screen.getByRole("button", { name: "Remover amizade" }));

        await waitFor(() => expect(removeMock).toHaveBeenCalledWith("u2"));
        expect(onChange).toHaveBeenCalledWith({ status: "none" });
    });
});