import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MessageReadDetails from "../../components/Chat/MessageReadDetails";
import api from "../../services/api";
import i18n from "../../i18n";

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

const getMock = vi.mocked(api.get);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("MessageReadDetails", () => {
    it("exibe detalhes com avatar e iniciais", async () => {
        getMock.mockResolvedValueOnce({
            data: {
                readDetails: [
                    {
                        userId: "u1",
                        name: "Ana",
                        avatar: "https://img/ana.png",
                        readAt: "2026-06-15T12:00:00.000Z",
                        sessionId: "s1",
                    },
                    {
                        userId: "u2",
                        name: "Bruno",
                        avatar: "",
                        readAt: "2026-06-15T12:05:00.000Z",
                        sessionId: "s2",
                    },
                ],
            },
        } as never);
        const onClose = vi.fn();
        render(<MessageReadDetails messageId="m1" onClose={onClose} />);

        expect(await screen.findByText("Ana")).toBeInTheDocument();
        expect(screen.getByText("Bruno")).toBeInTheDocument();
        expect(getMock).toHaveBeenCalledWith("/messages/m1/read-details");
        expect(screen.getByRole("img", { name: "Ana" })).toHaveAttribute(
            "src",
            "https://img/ana.png",
        );
        expect(screen.getByText("B")).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:readDetails.close"),
            }),
        );
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("mostra estado vazio", async () => {
        getMock.mockResolvedValueOnce({
            data: { readDetails: [] },
        } as never);
        render(<MessageReadDetails messageId="m1" onClose={vi.fn()} />);
        expect(
            await screen.findByText(i18n.t("chat:readDetails.empty")),
        ).toBeInTheDocument();
    });

    it("mostra erro ao carregar", async () => {
        getMock.mockRejectedValueOnce(new Error("falhou"));
        render(<MessageReadDetails messageId="m1" onClose={vi.fn()} />);
        expect(
            await screen.findByText(i18n.t("chat:readDetails.loadError")),
        ).toBeInTheDocument();
    });
});
