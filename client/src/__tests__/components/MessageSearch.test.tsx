import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MessageSearch from "../../components/Chat/MessageSearch";
import api from "../../services/api";
import i18n from "../../i18n";

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

const getMock = vi.mocked(api.get);

const messages = [
    { _id: "m1", content: "Olá" },
    { _id: "m2", content: "Outro" },
];

beforeEach(() => {
    vi.clearAllMocks();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("MessageSearch", () => {
    it("busca com debounce, navega resultados e fecha", async () => {
        vi.useFakeTimers();
        const onHighlight = vi.fn();
        const onQueryChange = vi.fn();
        const onClose = vi.fn();
        getMock.mockResolvedValueOnce({ data: { messages } } as never);
        render(
            <MessageSearch
                roomId="r1"
                onHighlight={onHighlight}
                onQueryChange={onQueryChange}
                onClose={onClose}
            />,
        );

        expect(getMock).not.toHaveBeenCalled();
        const input = screen.getByRole("textbox", {
            name: i18n.t("chat:search.ariaLabel"),
        });
        fireEvent.change(input, { target: { value: "oi" } });
        expect(onQueryChange).toHaveBeenCalledWith("oi");
        expect(getMock).not.toHaveBeenCalled();

        await act(async () => {
            await vi.advanceTimersByTimeAsync(310);
        });
        expect(getMock).toHaveBeenCalledWith("/messages/r1/search", {
            params: { limit: 50, filter: "all", q: "oi" },
            signal: expect.any(AbortSignal),
        });
        expect(screen.getByText("1/2")).toBeInTheDocument();

        fireEvent.click(screen.getByTitle(i18n.t("chat:search.next")));
        expect(screen.getByText("2/2")).toBeInTheDocument();
        expect(onHighlight).toHaveBeenCalledWith("m2");
        expect(
            screen.getByTitle(i18n.t("chat:search.next")),
        ).toBeDisabled();

        fireEvent.click(screen.getByTitle(i18n.t("chat:search.prev")));
        expect(screen.getByText("1/2")).toBeInTheDocument();
        expect(onHighlight).toHaveBeenCalledWith("m1");
        expect(
            screen.getByTitle(i18n.t("chat:search.prev")),
        ).toBeDisabled();

        fireEvent.click(screen.getByTitle(i18n.t("chat:search.close")));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("busca menções sem query e limpa resultados ao voltar para todas", async () => {
        vi.useFakeTimers();
        getMock.mockResolvedValueOnce({
            data: { messages: [messages[0]] },
        } as never);
        render(
            <MessageSearch
                roomId="r1"
                onHighlight={vi.fn()}
                onQueryChange={vi.fn()}
                onClose={vi.fn()}
            />,
        );

        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:search.mentions") }),
        );
        await act(async () => {
            await vi.advanceTimersByTimeAsync(310);
        });
        expect(getMock).toHaveBeenCalledWith("/messages/r1/search", {
            params: { limit: 50, filter: "mentions" },
            signal: expect.any(AbortSignal),
        });
        expect(screen.getByText("1/1")).toBeInTheDocument();
        expect(
            screen.getByTitle(i18n.t("chat:search.next")),
        ).toBeDisabled();
        expect(
            screen.getByTitle(i18n.t("chat:search.prev")),
        ).toBeDisabled();

        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:search.all") }),
        );
        await act(async () => {
            await vi.advanceTimersByTimeAsync(310);
        });
        expect(getMock).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("1/1")).not.toBeInTheDocument();
    });

    it("mostra ausência de resultados em erro e limpa query vazia", async () => {
        vi.useFakeTimers();
        const onQueryChange = vi.fn();
        getMock.mockRejectedValueOnce(new Error("falhou"));
        render(
            <MessageSearch
                roomId="r1"
                onHighlight={vi.fn()}
                onQueryChange={onQueryChange}
                onClose={vi.fn()}
            />,
        );

        const input = screen.getByRole("textbox", {
            name: i18n.t("chat:search.ariaLabel"),
        });
        fireEvent.change(input, { target: { value: "nada" } });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(310);
        });
        expect(
            screen.getByText(i18n.t("chat:search.noResults")),
        ).toBeInTheDocument();

        fireEvent.change(input, { target: { value: "" } });
        expect(onQueryChange).toHaveBeenLastCalledWith("");
        expect(
            screen.queryByText(i18n.t("chat:search.noResults")),
        ).not.toBeInTheDocument();
    });
});
