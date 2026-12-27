import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExportDialog from "../../components/Chat/ExportDialog";
import api from "../../services/api";
import i18n from "../../i18n";

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

const getMock = vi.mocked(api.get);
const originalCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");

beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        writable: true,
        value: vi.fn(() => "blob:export"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        writable: true,
        value: vi.fn(),
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    if (originalCreate) {
        Object.defineProperty(URL, "createObjectURL", originalCreate);
    } else {
        Reflect.deleteProperty(URL, "createObjectURL");
    }
    if (originalRevoke) {
        Object.defineProperty(URL, "revokeObjectURL", originalRevoke);
    } else {
        Reflect.deleteProperty(URL, "revokeObjectURL");
    }
});

describe("ExportDialog", () => {
    it("não renderiza fechado", () => {
        render(
            <ExportDialog
                isOpen={false}
                roomId="r1"
                roomName="Sala"
                onClose={vi.fn()}
            />,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(getMock).not.toHaveBeenCalled();
    });

    it("exporta conversa com nome do cabeçalho e baixa o arquivo", async () => {
        let downloaded = "";
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
            function (this: HTMLAnchorElement) {
                downloaded = this.download;
            },
        );
        getMock.mockResolvedValueOnce({
            data: new Blob(["conteudo"]),
            headers: {
                "content-disposition": 'attachment; filename="conversa.pdf"',
            },
        } as never);
        const onClose = vi.fn();
        render(
            <ExportDialog
                isOpen
                roomId="r1"
                roomName="Sala"
                onClose={onClose}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:export.export") }),
        );
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(getMock).toHaveBeenCalledWith("/messages/r1/export", {
            responseType: "blob",
        });
        expect(downloaded).toBe("conversa.pdf");
        expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:export");
    });

    it("usa nome da sala ou fallback quando não há content-disposition", async () => {
        let downloaded = "";
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
            function (this: HTMLAnchorElement) {
                downloaded = this.download;
            },
        );
        getMock.mockResolvedValueOnce({
            data: new Blob(["x"]),
            headers: {},
        } as never);
        const onClose = vi.fn();
        const { rerender } = render(
            <ExportDialog
                isOpen
                roomId="r1"
                roomName="Nome da Sala"
                onClose={onClose}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:export.export") }),
        );
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(downloaded).toBe("Nome da Sala.pdf");

        getMock.mockResolvedValueOnce({
            data: new Blob(["x"]),
            headers: {},
        } as never);
        rerender(
            <ExportDialog
                isOpen
                roomId="r1"
                roomName=""
                onClose={onClose}
            />,
        );
        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:export.export") }),
        );
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
        expect(downloaded).toBe(`${i18n.t("chat:export.fileFallback")}.pdf`);
    });

    it("exibe erro e bloqueia ações enquanto exporta", async () => {
        let resolveRequest: ((value: unknown) => void) | undefined;
        getMock.mockReturnValueOnce(
            new Promise((resolve) => {
                resolveRequest = resolve;
            }) as never,
        );
        const onClose = vi.fn();
        render(
            <ExportDialog
                isOpen
                roomId="r1"
                roomName="Sala"
                onClose={onClose}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:export.export") }),
        );
        await waitFor(() =>
            expect(
                screen.getByRole("button", {
                    name: i18n.t("chat:export.exporting"),
                }),
            ).toBeDisabled(),
        );
        expect(
            screen.getByRole("button", { name: i18n.t("chat:export.cancel") }),
        ).toBeDisabled();

        resolveRequest?.({
            data: new Blob(["x"]),
            headers: {},
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

        getMock.mockRejectedValueOnce(new Error("falhou"));
        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:export.export") }),
        );
        expect(await screen.findByRole("alert")).toHaveTextContent(
            i18n.t("chat:export.error"),
        );
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
