import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import BlockedUsers from "../../components/Settings/BlockedUsers";
import api from "../../services/api";
import i18n from "../../i18n";

const { showToastMock } = vi.hoisted(() => ({ showToastMock: vi.fn() }));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../services/api", () => ({
    default: { get: vi.fn(), delete: vi.fn() },
}));

const apiGet = vi.mocked(api.get);
const apiDelete = vi.mocked(api.delete);

const blocked = [
    { _id: "u1", name: "Ana", publicId: "A1" },
    { _id: "u2", name: "Bia", publicId: "B2" },
];

beforeEach(() => {
    vi.clearAllMocks();
    apiGet.mockResolvedValue({ data: { blockedUsers: blocked } });
});

describe("BlockedUsers", () => {
    it("lista bloqueados e desbloqueia removendo o usuário da lista", async () => {
        apiDelete.mockResolvedValue({ data: {} });
        render(<BlockedUsers />);

        expect(await screen.findByText("Ana")).toBeInTheDocument();
        expect(screen.getByText("Bia")).toBeInTheDocument();

        const buttons = screen.getAllByRole("button", {
            name: i18n.t("settings:blocked.unblock"),
        });
        fireEvent.click(buttons[0]);

        await waitFor(() =>
            expect(apiDelete).toHaveBeenCalledWith("/user/u1/block"),
        );
        await waitFor(() =>
            expect(screen.queryByText("Ana")).not.toBeInTheDocument(),
        );
        expect(screen.getByText("Bia")).toBeInTheDocument();
        expect(showToastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "info" }),
        );
    });

    it("mantém o usuário e avisa erro quando o desbloqueio falha", async () => {
        apiDelete.mockRejectedValue(new Error("falhou"));
        render(<BlockedUsers />);
        await screen.findByText("Ana");

        fireEvent.click(
            screen.getAllByRole("button", {
                name: i18n.t("settings:blocked.unblock"),
            })[0],
        );

        await waitFor(() =>
            expect(showToastMock).toHaveBeenCalledWith(
                expect.objectContaining({ type: "error", message: "falhou" }),
            ),
        );
        expect(screen.getByText("Ana")).toBeInTheDocument();
    });

    it("mostra estado vazio e estado de erro de carga", async () => {
        apiGet.mockResolvedValueOnce({ data: { blockedUsers: [] } });
        const first = render(<BlockedUsers />);
        expect(
            await screen.findByText(i18n.t("settings:blocked.empty")),
        ).toBeInTheDocument();
        first.unmount();

        apiGet.mockRejectedValueOnce(new Error("falha ao carregar"));
        render(<BlockedUsers />);
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "falha ao carregar",
        );
    });
});
