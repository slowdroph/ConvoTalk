import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PinnedMessagesDialog from "../../components/Chat/PinnedMessagesDialog";
import api from "../../services/api";
import i18n from "../../i18n";

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

const getMock = vi.mocked(api.get);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("PinnedMessagesDialog", () => {
    it("não renderiza fechado", () => {
        render(
            <PinnedMessagesDialog
                isOpen={false}
                roomId="r1"
                onClose={vi.fn()}
                onOpenThread={vi.fn()}
                onUnpin={vi.fn()}
            />,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(getMock).not.toHaveBeenCalled();
    });

    it("lista mensagens fixadas e dispara ações", async () => {
        const pinnedMessage = {
            _id: "m1",
            content: "Mensagem fixada",
            sender: { name: "Ana" },
            attachments: [],
        };
        const attachmentMessage = {
            _id: "m2",
            content: "",
            sender: null,
            attachments: [{ url: "x" }],
        };
        getMock.mockResolvedValueOnce({
            data: {
                pinnedMessages: [
                    {
                        message: pinnedMessage,
                        pinnedBy: "u1",
                        pinnedAt: "2026-06-15T12:00:00.000Z",
                    },
                    {
                        message: attachmentMessage,
                        pinnedBy: "u2",
                        pinnedAt: "2026-06-16T12:00:00.000Z",
                    },
                ],
            },
        } as never);
        const onOpenThread = vi.fn();
        const onUnpin = vi.fn();
        render(
            <PinnedMessagesDialog
                isOpen
                roomId="r1"
                onClose={vi.fn()}
                onOpenThread={onOpenThread}
                onUnpin={onUnpin}
            />,
        );

        expect(await screen.findByText("Mensagem fixada")).toBeInTheDocument();
        expect(getMock).toHaveBeenCalledWith("/rooms/r1/pinned");
        expect(
            screen.getByText(i18n.t("chat:pinned.attachment")),
        ).toBeInTheDocument();
        expect(screen.getByText(/desconhecido/i)).toBeInTheDocument();

        const openButtons = screen.getAllByTitle(
            i18n.t("chat:pinned.openThread"),
        );
        fireEvent.click(openButtons[0]);
        expect(onOpenThread).toHaveBeenCalledWith(pinnedMessage);

        const unpinButtons = screen.getAllByTitle(
            i18n.t("chat:pinned.unpin"),
        );
        fireEvent.click(unpinButtons[1]);
        expect(onUnpin).toHaveBeenCalledWith("m2");
    });

    it("mostra estado vazio", async () => {
        getMock.mockResolvedValueOnce({
            data: { pinnedMessages: [] },
        } as never);
        render(
            <PinnedMessagesDialog
                isOpen
                roomId="r1"
                onClose={vi.fn()}
                onOpenThread={vi.fn()}
                onUnpin={vi.fn()}
            />,
        );
        expect(
            await screen.findByText(i18n.t("chat:pinned.empty")),
        ).toBeInTheDocument();
    });

    it("mostra erro ao carregar", async () => {
        getMock.mockRejectedValueOnce(new Error("falhou"));
        render(
            <PinnedMessagesDialog
                isOpen
                roomId="r1"
                onClose={vi.fn()}
                onOpenThread={vi.fn()}
                onUnpin={vi.fn()}
            />,
        );
        await waitFor(() =>
            expect(screen.getByText("falhou")).toBeInTheDocument(),
        );
    });
});
