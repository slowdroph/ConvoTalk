import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SuggestedUsers from "../../components/Chat/SuggestedUsers";
import api from "../../services/api";
import i18n from "../../i18n";

const { navigateMock, createDirectRoomMock, socketState } = vi.hoisted(() => ({
    navigateMock: vi.fn(),
    createDirectRoomMock: vi.fn(),
    socketState: {
        onlineUsers: [{ userId: "u1" }] as Array<{ userId: string }>,
    },
}));

vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigateMock,
}));

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

vi.mock("../../services/rooms", () => ({
    createDirectRoom: createDirectRoomMock,
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ onlineUsers: socketState.onlineUsers }),
}));

const getMock = vi.mocked(api.get);

const baseUsers = [
    {
        _id: "u1",
        name: "Ana",
        publicId: "ana1",
        avatar: "",
        status: "",
        country: "BR",
    },
    {
        _id: "u2",
        name: "Bruno",
        publicId: "bruno2",
        avatar: "https://img/b.png",
        status: "Ocupado",
        country: "",
    },
];

beforeEach(() => {
    vi.clearAllMocks();
    socketState.onlineUsers = [{ userId: "u1" }];
});

describe("SuggestedUsers", () => {
    it("mostra carregamento e lista sugestões com presença e perfil", async () => {
        let resolveGet:
            | ((value: { data: unknown }) => void)
            | undefined;
        getMock.mockReturnValueOnce(
            new Promise((resolve) => {
                resolveGet = resolve;
            }) as never,
        );
        const onConversationCreated = vi.fn();
        render(
            <SuggestedUsers onConversationCreated={onConversationCreated} />,
        );

        expect(
            screen.getByRole("status", {
                name: i18n.t("chat:suggestions.loading"),
            }),
        ).toBeInTheDocument();
        expect(getMock).toHaveBeenCalledWith("/users/suggestions", {
            params: { limit: 8 },
            signal: expect.any(AbortSignal),
        });

        await act(async () => {
            resolveGet?.({ data: baseUsers });
        });
        expect(await screen.findByText("Ana")).toBeInTheDocument();
        expect(screen.getByText("Bruno")).toBeInTheDocument();
        expect(
            screen.getByText(i18n.t("chat:suggestions.online")),
        ).toBeInTheDocument();
        expect(screen.getByText("Ocupado")).toBeInTheDocument();
        expect(
            screen.getByText(
                i18n.t("chat:suggestions.userCount", { count: 2 }),
            ),
        ).toHaveClass("text-primary");
        expect(
            screen.getByText(i18n.t("chat:suggestions.online")).closest("p"),
        ).toHaveClass("text-presence-online");
        expect(screen.getByText("Ana").closest("li")).toHaveClass(
            "bg-surface-container",
            "border-outline-variant",
        );
        for (const chatButton of screen.getAllByRole("button", {
            name: i18n.t("chat:suggestions.chat"),
        })) {
            expect(chatButton).toHaveClass(
                "bg-primary",
                "text-on-primary",
                "min-h-11",
            );
        }

        const profileButton = screen.getByRole("button", {
            name: i18n.t("chat:suggestions.viewProfileOf", {
                name: "Ana",
            }),
        });
        expect(profileButton).toHaveClass(
            "min-h-11",
            "min-w-11",
            "hover:bg-primary-soft",
            "hover:text-primary",
        );

        fireEvent.click(profileButton);
        expect(navigateMock).toHaveBeenCalledWith("/profile/u1");
    });

    it("inicia conversa direta e impede cliques duplicados", async () => {
        const data = baseUsers[0];
        getMock.mockResolvedValueOnce({ data: { data: [data] } } as never);
        let resolveCreate: ((value: { _id: string }) => void) | undefined;
        createDirectRoomMock.mockReturnValueOnce(
            new Promise((resolve) => {
                resolveCreate = resolve;
            }),
        );
        const onConversationCreated = vi.fn();
        render(
            <SuggestedUsers onConversationCreated={onConversationCreated} />,
        );
        await screen.findByText("Ana");

        const chatButton = screen.getByRole("button", {
            name: i18n.t("chat:suggestions.chat"),
        });
        fireEvent.click(chatButton);
        expect(createDirectRoomMock).toHaveBeenCalledWith("u1");
        expect(chatButton).toBeDisabled();
        fireEvent.click(chatButton);
        expect(createDirectRoomMock).toHaveBeenCalledTimes(1);

        await act(async () => {
            resolveCreate?.({ _id: "room-new" });
        });
        expect(onConversationCreated).toHaveBeenCalledWith("room-new");
    });

    it("mostra erro ao carregar, repete busca e erro ao criar conversa", async () => {
        getMock.mockRejectedValueOnce(
            new Error("Falha ao buscar sugestões"),
        );
        render(<SuggestedUsers onConversationCreated={vi.fn()} />);
        const errorAlert = await screen.findByRole("alert");
        expect(errorAlert).toHaveTextContent("Falha ao buscar sugestões");
        expect(errorAlert).toHaveClass("text-error");

        getMock.mockResolvedValueOnce({ data: [baseUsers[0]] } as never);
        createDirectRoomMock.mockRejectedValueOnce(
            new Error("Não foi possível criar"),
        );
        const retryButton = screen.getByRole("button", {
            name: i18n.t("chat:suggestions.retry"),
        });
        expect(retryButton).toHaveClass("text-primary", "hover:text-primary-hover");
        fireEvent.click(retryButton);
        expect(await screen.findByText("Ana")).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:suggestions.chat"),
            }),
        );
        await waitFor(() =>
            expect(screen.getByRole("alert")).toHaveTextContent(
                "Não foi possível criar",
            ),
        );
    });

    it("ignora cancelamento e retorna vazio sem sugestões", async () => {
        const abortError = new Error("cancelado");
        abortError.name = "AbortError";
        getMock.mockRejectedValueOnce(abortError);
        const { container } = render(
            <SuggestedUsers onConversationCreated={vi.fn()} />,
        );
        await waitFor(() => expect(container).toBeEmptyDOMElement());
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});
