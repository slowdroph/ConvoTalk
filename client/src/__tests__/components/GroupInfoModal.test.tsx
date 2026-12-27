import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import GroupInfoModal from "../../components/Chat/GroupInfoModal";
import api from "../../services/api";
import i18n from "../../i18n";
import type { Room } from "../../types";

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }));

vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigateMock,
}));

vi.mock("../../services/api", () => ({
    default: { post: vi.fn() },
}));

const postMock = vi.mocked(api.post);

function makeRoom(overrides: Partial<Room> = {}): Room {
    return {
        _id: "r1",
        name: "Sala de Estudos",
        avatar: "https://img/room.png",
        description: "Grupo para estudar",
        visibility: "public",
        createdBy: "me",
        participants: [
            { _id: "me", name: "Eu", avatar: "" },
            { _id: "u2", name: "Ana", avatar: "" },
            { _id: "u3", name: "Bia", avatar: "" },
        ],
        admins: [
            { _id: "me", name: "Eu", avatar: "" },
            { _id: "u2", name: "Ana", avatar: "" },
        ],
        ...overrides,
    } as Room;
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("GroupInfoModal", () => {
    it("não renderiza fechado", () => {
        render(
            <GroupInfoModal
                isOpen={false}
                room={makeRoom()}
                currentUserId="me"
                onClose={vi.fn()}
                onLeft={vi.fn()}
            />,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("exibe membros com papéis, abre perfil e sai do grupo", async () => {
        postMock.mockResolvedValueOnce({} as never);
        const onClose = vi.fn();
        const onLeft = vi.fn();
        render(
            <GroupInfoModal
                isOpen
                room={makeRoom()}
                currentUserId="me"
                onClose={onClose}
                onLeft={onLeft}
            />,
        );

        expect(
            screen.getByRole("dialog", {
                name: i18n.t("chat:group.infoAria"),
            }),
        ).toBeInTheDocument();
        expect(screen.getByText("Sala de Estudos")).toBeInTheDocument();
        expect(screen.getByText("Grupo para estudar")).toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:group.publicBadge")),
        ).toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:group.memberCount", { count: 3 })),
        ).toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:group.creator")),
        ).toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:group.admin")),
        ).toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:group.member")),
        ).toBeInTheDocument();
        expect(screen.getByText(/você/i)).toBeInTheDocument();
        expect(
            screen.getAllByTitle(i18n.t("chat:group.viewProfile")),
        ).toHaveLength(2);

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:group.viewProfileOf", { name: "Ana" }),
            }),
        );
        expect(navigateMock).toHaveBeenCalledWith("/profile/u2");

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:group.leaveGroup"),
            }),
        );
        const confirmDialog = screen.getByRole("dialog", {
            name: i18n.t("chat:group.leaveConfirmTitle"),
        });
        fireEvent.click(
            within(confirmDialog).getByRole("button", {
                name: i18n.t("chat:group.leave"),
            }),
        );
        await waitFor(() => expect(onLeft).toHaveBeenCalledWith("r1"));
        expect(postMock).toHaveBeenCalledWith("/rooms/r1/leave");
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("fecha por ESC e cancela saída", () => {
        const onClose = vi.fn();
        render(
            <GroupInfoModal
                isOpen
                room={makeRoom({ visibility: undefined })}
                currentUserId="me"
                onClose={onClose}
                onLeft={vi.fn()}
            />,
        );
        expect(
            screen.getByText(i18n.t("chat:group.privateBadge")),
        ).toBeInTheDocument();
        fireEvent.keyDown(
            screen.getByRole("dialog", {
                name: i18n.t("chat:group.infoAria"),
            }),
            { key: "Escape" },
        );
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:group.leaveGroup"),
            }),
        );
        expect(
            screen.getByRole("dialog", {
                name: i18n.t("chat:group.leaveConfirmTitle"),
            }),
        ).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("common:actions.cancel"),
            }),
        );
        expect(
            screen.queryByRole("dialog", {
                name: i18n.t("chat:group.leaveConfirmTitle"),
            }),
        ).not.toBeInTheDocument();
        expect(postMock).not.toHaveBeenCalled();
    });

    it("exibe erro ao sair", async () => {
        postMock.mockRejectedValueOnce(new Error("Falha ao sair"));
        const onLeft = vi.fn();
        render(
            <GroupInfoModal
                isOpen
                room={makeRoom()}
                currentUserId="me"
                onClose={vi.fn()}
                onLeft={onLeft}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:group.leaveGroup"),
            }),
        );
        const confirmDialog = screen.getByRole("dialog", {
            name: i18n.t("chat:group.leaveConfirmTitle"),
        });
        fireEvent.click(
            within(confirmDialog).getByRole("button", {
                name: i18n.t("chat:group.leave"),
            }),
        );
        expect(await screen.findByText("Falha ao sair")).toBeInTheDocument();
        expect(onLeft).not.toHaveBeenCalled();
        expect(
            screen.queryByRole("dialog", {
                name: i18n.t("chat:group.leaveConfirmTitle"),
            }),
        ).not.toBeInTheDocument();
    });

    it("bloqueia saída do criador sem outro admin ou sozinho", () => {
        const { rerender } = render(
            <GroupInfoModal
                isOpen
                room={makeRoom({
                    participants: [
                        { _id: "me", name: "Eu", avatar: "", publicId: "ME" },
                    ],
                    admins: [
                        { _id: "me", name: "Eu", avatar: "", publicId: "ME" },
                    ],
                })}
                currentUserId="me"
                onClose={vi.fn()}
                onLeft={vi.fn()}
            />,
        );
        const leaveButton = screen.getByRole("button", {
            name: i18n.t("chat:group.leaveGroup"),
        });
        expect(leaveButton).toBeDisabled();
        expect(leaveButton).toHaveAttribute(
            "title",
            i18n.t("chat:group.leaveBlockedPromote"),
        );
        expect(
            screen.getByText(i18n.t("chat:group.soleMemberHint")),
        ).toBeInTheDocument();

        rerender(
            <GroupInfoModal
                isOpen
                room={makeRoom({
                    admins: [
                        { _id: "me", name: "Eu", avatar: "", publicId: "ME" },
                    ],
                })}
                currentUserId="me"
                onClose={vi.fn()}
                onLeft={vi.fn()}
            />,
        );
        expect(
            screen.getByText(i18n.t("chat:group.creatorPromoteHint")),
        ).toBeInTheDocument();
    });
});
