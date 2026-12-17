import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import MessageList from "../../components/Chat/MessageList";
import type { Message } from "../../types";

const scrollToIndexMock = vi.fn();

vi.mock("@tanstack/react-virtual", () => ({
    useVirtualizer: ({
        count,
        getItemKey,
    }: {
        count: number;
        getItemKey: (index: number) => string;
    }) => ({
        getTotalSize: () => count * 90,
        getVirtualItems: () =>
            Array.from({ length: count }, (_, index) => ({
                index,
                key: getItemKey(index),
                start: index * 90,
                size: 90,
            })),
        measureElement: vi.fn(),
        scrollToIndex: scrollToIndexMock,
    }),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: { _id: "me", name: "Eu" } }),
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({
        onlineUsers: [],
        socket: { emit: vi.fn() },
    }),
}));

const noop = vi.fn();

function makeMessage(
    id: string,
    createdAt: Date,
    overrides: Partial<Message> = {},
): Message {
    return {
        _id: id,
        sender: {
            _id: "ana",
            name: "Ana",
            publicId: "ANA1",
            avatar: "",
        },
        content: `Mensagem ${id}`,
        type: "text",
        room: "room-1",
        deleted: false,
        edited: false,
        reactions: {},
        createdAt: createdAt.toISOString(),
        ...overrides,
    };
}

function renderList(
    messages: Message[],
    overrides: Partial<Parameters<typeof MessageList>[0]> = {},
) {
    return render(
        <MessageList
            messages={messages}
            typingUsers={[]}
            loading={false}
            loadingMore={false}
            hasMore={false}
            currentUserId="me"
            onLoadMore={noop}
            onDeleteMessage={noop}
            onEditMessage={noop}
            onToggleReaction={noop}
            {...overrides}
        />,
    );
}

function localDate(daysAgo: number, hour: number, minute: number): Date {
    const now = new Date();
    return new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - daysAgo,
        hour,
        minute,
        0,
    );
}

describe("MessageList", () => {
    beforeEach(() => {
        scrollToIndexMock.mockClear();
        noop.mockClear();
    });

    it("mostra skeletons durante o primeiro carregamento sem exibir vazio", () => {
        renderList([], { loading: true });

        expect(
            screen.getByRole("status", { name: "Carregando..." }),
        ).toBeInTheDocument();
        expect(
            screen.queryByText("Nenhuma mensagem ainda. Comece a conversar!"),
        ).not.toBeInTheDocument();
    });

    it("mostra o estado vazio apenas quando o carregamento terminou sem mensagens", () => {
        renderList([], { loading: false });

        expect(
            screen.getByText("Nenhuma mensagem ainda. Comece a conversar!"),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("status", { name: "Carregando..." }),
        ).not.toBeInTheDocument();
    });

    it("renderiza separadores localizados e agrupa mensagens consecutivas do mesmo autor", () => {
        const messages = [
            makeMessage("yesterday", localDate(1, 9, 15), {
                content: "Mensagem de ontem",
            }),
            makeMessage("m1", localDate(0, 10, 0), { content: "Oi 1" }),
            makeMessage("m2", localDate(0, 10, 2), { content: "Oi 2" }),
            makeMessage("m3", localDate(0, 10, 3), {
                sender: {
                    _id: "bia",
                    name: "Bia",
                    publicId: "BIA1",
                    avatar: "",
                },
                content: "Outra pessoa",
            }),
        ];

        renderList(messages);

        const separators = screen.getAllByRole("separator");
        expect(separators.map((node) => node.getAttribute("aria-label"))).toEqual(
            ["Ontem", "Hoje"],
        );
        expect(screen.getAllByText("Ana")).toHaveLength(2);
        expect(screen.getByText("Bia")).toBeInTheDocument();
        expect(screen.queryByText("Mensagem m1")).not.toBeInTheDocument();
        expect(screen.getByText("Oi 1")).toBeInTheDocument();
        expect(screen.queryByText("10:00")).not.toBeInTheDocument();
        expect(screen.getByText("10:02")).toBeInTheDocument();
        expect(screen.getByText("10:03")).toBeInTheDocument();
    });

    it("quebra o agrupamento em respostas e mensagens de sistema", () => {
        const messages = [
            makeMessage("m1", localDate(0, 10, 0), { content: "Primeira" }),
            makeMessage("reply", localDate(0, 10, 1), {
                content: "Respondendo",
                parentMessage: {
                    _id: "parent",
                    sender: {
                        _id: "bia",
                        name: "Bia",
                        publicId: "BIA1",
                    },
                    content: "Original",
                },
            }),
            makeMessage("system", localDate(0, 10, 2), {
                type: "system",
                sender: null,
                content: "Ana entrou no grupo",
            }),
            makeMessage("m2", localDate(0, 10, 3), { content: "Depois" }),
        ];

        renderList(messages);

        expect(screen.getAllByText("Ana")).toHaveLength(3);
        expect(screen.getByText("Original")).toBeInTheDocument();
        expect(screen.getByText("Ana entrou no grupo")).toBeInTheDocument();
    });

    it("exibe o indicador de leitura apenas na última mensagem do grupo próprio", () => {
        const messages = [
            makeMessage("own-1", localDate(0, 10, 0), {
                sender: {
                    _id: "me",
                    name: "Eu",
                    publicId: "EU1",
                    avatar: "",
                },
                content: "Minha 1",
                readBy: ["ana"],
            }),
            makeMessage("own-2", localDate(0, 10, 1), {
                sender: {
                    _id: "me",
                    name: "Eu",
                    publicId: "EU1",
                    avatar: "",
                },
                content: "Minha 2",
                readBy: ["ana"],
            }),
        ];

        renderList(messages);

        expect(screen.getAllByText(/Lido/)).toHaveLength(1);
        expect(screen.queryByText(/10:00/)).not.toBeInTheDocument();
        expect(screen.getByText(/10:01/)).toBeInTheDocument();
    });

    it("mantém o botão de carregar mensagens anteriores", () => {
        renderList([makeMessage("m1", localDate(0, 10, 0))], {
            hasMore: true,
        });

        expect(
            screen.getByRole("button", {
                name: "Carregar mensagens anteriores",
            }),
        ).toBeInTheDocument();
    });
});
