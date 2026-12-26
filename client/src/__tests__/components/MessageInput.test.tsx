import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MessageInput from "../../components/Chat/MessageInput";
import { queuePendingMessage } from "../../lib/offlineStorage";
import type { Message } from "../../types";

const { authState } = vi.hoisted(() => ({
    authState: {
        current: {
            _id: "u1",
            name: "Teste",
            avatar: "",
            status: "",
            verified: true,
            messageQuota: null,
        } as {
            _id: string;
            name: string;
            avatar: string;
            status: string;
            verified: boolean;
            messageQuota: {
                limit: number;
                used: number;
                remaining: number;
                resetAt: string;
            } | null;
        },
    },
}));

const socketMock = vi.hoisted(() => ({ emit: vi.fn() }));
const socketState = vi.hoisted(() => ({ connected: true }));
const apiPostMock = vi.hoisted(() => vi.fn());
const showToastMock = vi.hoisted(() => vi.fn());

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({
        socket: socketMock,
        connected: socketState.connected,
    }),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: authState.current }),
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../services/api", () => ({
    default: { post: apiPostMock },
}));

vi.mock("../../lib/offlineStorage", () => ({
    queuePendingMessage: vi.fn(),
}));

function getActionsButton() {
    return screen.getByRole("button", { name: "Ações da mensagem" });
}

const exhaustedQuota = {
    limit: 20,
    used: 20,
    remaining: 0,
    resetAt: "2026-11-29T00:00:00.000Z",
};

describe("MessageInput", () => {
    beforeEach(() => {
        authState.current = {
            _id: "u1",
            name: "Teste",
            avatar: "",
            status: "",
            verified: true,
            messageQuota: null,
        };
        socketState.connected = true;
        socketMock.emit.mockReset();
        socketMock.emit.mockImplementation((...args: unknown[]) => {
            const callback = args[args.length - 1];
            if (typeof callback === "function") {
                (callback as (response: { error?: string }) => void)({});
            }
        });
        apiPostMock.mockReset();
        showToastMock.mockReset();
        vi.mocked(queuePendingMessage).mockReset();
        vi.mocked(queuePendingMessage).mockResolvedValue(undefined);
    });
    it("mantém as ações recolhidas até o usuário abrir o menu", async () => {
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        const trigger = getActionsButton();
        expect(trigger).toHaveAttribute("aria-expanded", "false");

        await user.click(trigger);
        expect(trigger).toHaveAttribute("aria-expanded", "true");

        await user.keyboard("{Escape}");
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("fecha o menu de ações ao tocar fora dele", async () => {
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        const trigger = getActionsButton();
        await user.click(trigger);
        expect(trigger).toHaveAttribute("aria-expanded", "true");

        await user.click(
            screen.getByRole("textbox", { name: "Escrever mensagem" }),
        );
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("mantém as ações acessíveis no desktop", () => {
        render(<MessageInput roomId="room-1" />);

        expect(getActionsButton()).toHaveAttribute(
            "aria-controls",
            "composer-actions",
        );
        expect(
            screen.getByRole("group", { name: "Ações da mensagem" }),
        ).toBeInTheDocument();
    });

    it("bloqueia o envio quando a cota diária acabou", async () => {
        authState.current = {
            ...authState.current,
            verified: false,
            messageQuota: exhaustedQuota,
        };
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        const textbox = screen.getByRole("textbox", {
            name: "Escrever mensagem",
        });
        expect(textbox).toHaveAttribute(
            "placeholder",
            "Limite diário de mensagens atingido",
        );

        await user.type(textbox, "Olá");
        await user.keyboard("{Enter}");

        await waitFor(() =>
            expect(
                screen.getByText(
                    "Você atingiu o limite diário de mensagens. Confirme seu email para continuar conversando.",
                ),
            ).toBeInTheDocument(),
        );
        expect(queuePendingMessage).not.toHaveBeenCalled();
    });

    it("permite escrever normalmente enquanto há cota disponível", async () => {
        authState.current = {
            ...authState.current,
            verified: false,
            messageQuota: { ...exhaustedQuota, used: 19, remaining: 1 },
        };
        render(<MessageInput roomId="room-1" />);

        expect(
            screen.getByRole("textbox", { name: "Escrever mensagem" }),
        ).toHaveAttribute("placeholder", "Digite sua mensagem...");
    });

    it("mostra o microfone quando o input está vazio", () => {
        render(<MessageInput roomId="room-1" />);

        const mic = screen.getByRole("button", {
            name: "Gravar mensagem de voz",
        });
        expect(mic).toBeEnabled();
        expect(
            screen.queryByRole("button", { name: "Enviar mensagem" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getAllByRole("button", { name: "Gravar mensagem de voz" }),
        ).toHaveLength(1);
    });

    it("troca o microfone pelo botão de enviar ao digitar", async () => {
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        await user.type(
            screen.getByRole("textbox", { name: "Escrever mensagem" }),
            "Olá",
        );

        expect(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        ).toBeEnabled();
        expect(
            screen.queryByRole("button", { name: "Gravar mensagem de voz" }),
        ).not.toBeInTheDocument();
    });

    it("volta ao microfone ao limpar o input", async () => {
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        const textbox = screen.getByRole("textbox", {
            name: "Escrever mensagem",
        });
        await user.type(textbox, "Olá");
        await user.clear(textbox);

        expect(
            screen.getByRole("button", { name: "Gravar mensagem de voz" }),
        ).toBeEnabled();
    });

    it("desabilita o microfone com cota diária esgotada", () => {
        authState.current = {
            ...authState.current,
            verified: false,
            messageQuota: exhaustedQuota,
        };
        render(<MessageInput roomId="room-1" />);

        expect(
            screen.getByRole("button", { name: "Gravar mensagem de voz" }),
        ).toBeDisabled();
    });

    it("grava ao segurar e finaliza ao soltar", async () => {
        const descriptor = Object.getOwnPropertyDescriptor(
            navigator,
            "mediaDevices",
        );
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia: vi.fn().mockResolvedValue({
                    getTracks: () => [{ stop: vi.fn() }],
                }),
            },
        });

        class FakeMediaRecorder {
            static isTypeSupported = () => true;
            state = "inactive";
            ondataavailable: ((event: { data: Blob }) => void) | null = null;
            onstop: (() => void) | null = null;
            stream: MediaStream;
            options?: MediaRecorderOptions;

            constructor(stream: MediaStream, options?: MediaRecorderOptions) {
                this.stream = stream;
                this.options = options;
            }

            start() {
                this.state = "recording";
            }

            stop() {
                this.state = "inactive";
                this.onstop?.();
            }
        }
        vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

        try {
            const view = render(<MessageInput roomId="room-1" />);
            const mic = screen.getByRole("button", {
                name: "Gravar mensagem de voz",
            });

            const pointerDown = new Event("pointerdown", {
                bubbles: true,
                cancelable: true,
            });
            Object.defineProperty(pointerDown, "button", { value: 0 });
            Object.defineProperty(pointerDown, "pointerId", { value: 1 });
            fireEvent(mic, pointerDown);

            await waitFor(() =>
                expect(
                    screen.getByRole("button", { name: "Cancelar gravação" }),
                ).toBeInTheDocument(),
            );

            const pointerUp = new Event("pointerup", { bubbles: true });
            Object.defineProperty(pointerUp, "pointerId", { value: 1 });
            fireEvent(window, pointerUp);

            await waitFor(() =>
                expect(
                    screen.queryByRole("button", { name: "Cancelar gravação" }),
                ).not.toBeInTheDocument(),
            );
            await waitFor(() =>
                expect(
                    screen.getByRole("button", {
                        name: "Gravar mensagem de voz",
                    }),
                ).toBeEnabled(),
            );

            view.unmount();
        } finally {
            if (descriptor) {
                Object.defineProperty(navigator, "mediaDevices", descriptor);
            } else {
                Reflect.deleteProperty(navigator, "mediaDevices");
            }
            vi.unstubAllGlobals();
        }
    });

    it("envia mensagem com clientMessageId e registra mensagem otimista", async () => {
        const user = userEvent.setup();
        const onOptimistic = vi.fn();
        render(
            <MessageInput
                roomId="room-1"
                onOptimisticMessage={onOptimistic}
            />,
        );

        const textbox = screen.getByRole("textbox", {
            name: "Escrever mensagem",
        });
        await user.type(textbox, "  Olá pessoal  ");
        await user.click(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        );

        await waitFor(() =>
            expect(socketMock.emit).toHaveBeenCalledWith(
                "message",
                expect.objectContaining({
                    roomId: "room-1",
                    content: "Olá pessoal",
                    attachments: [],
                    clientMessageId: expect.any(String),
                }),
                expect.any(Function),
            ),
        );
        const messageCall = socketMock.emit.mock.calls.find(
            ([event]) => event === "message",
        );
        const payload = messageCall?.[1] as { clientMessageId: string };
        expect(onOptimistic).toHaveBeenCalledTimes(1);
        expect(onOptimistic.mock.calls[0][0]).toMatchObject({
            _id: `temp-${payload.clientMessageId}`,
            room: "room-1",
            content: "Olá pessoal",
            status: "pending",
            clientMessageId: payload.clientMessageId,
            sender: { _id: "u1", name: "Teste" },
        });
        expect(textbox).toHaveValue("");
    });

    it("envia resposta usando o evento reply e o parentId", async () => {
        const user = userEvent.setup();
        const onOptimistic = vi.fn();
        const onCancelReply = vi.fn();
        const replyingTo: Message = {
            _id: "parent-1",
            sender: { _id: "u2", name: "Bia", avatar: "", status: "" },
            content: "original",
            room: "room-1",
            deleted: false,
            edited: false,
            reactions: {},
            attachments: [],
            readBy: [],
            createdAt: "2026-01-01T00:00:00.000Z",
        };
        render(
            <MessageInput
                roomId="room-1"
                replyingTo={replyingTo}
                onCancelReply={onCancelReply}
                onOptimisticMessage={onOptimistic}
            />,
        );

        await user.type(
            screen.getByRole("textbox", { name: "Escrever mensagem" }),
            "Resposta",
        );
        await user.click(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        );

        await waitFor(() =>
            expect(socketMock.emit).toHaveBeenCalledWith(
                "reply",
                expect.objectContaining({
                    roomId: "room-1",
                    parentId: "parent-1",
                    content: "Resposta",
                    attachments: [],
                    clientMessageId: expect.any(String),
                }),
                expect.any(Function),
            ),
        );
        expect(onCancelReply).toHaveBeenCalledTimes(1);
        expect(onOptimistic.mock.calls[0][0].parentMessage).toMatchObject({
            _id: "parent-1",
            content: "original",
        });
    });

    it("enfileira mensagem quando está offline e não emite pelo socket", async () => {
        socketState.connected = false;
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        const textbox = screen.getByRole("textbox", {
            name: "Escrever mensagem",
        });
        await user.type(textbox, "  Para depois  ");
        await user.click(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        );

        await waitFor(() =>
            expect(queuePendingMessage).toHaveBeenCalledWith(
                "room-1",
                "Para depois",
            ),
        );
        expect(showToastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "info" }),
        );
        expect(textbox).toHaveValue("");
        expect(socketMock.emit).not.toHaveBeenCalledWith(
            "message",
            expect.anything(),
            expect.anything(),
        );
    });

    it("recusa arquivos offline sem enfileirar", async () => {
        socketState.connected = false;
        const user = userEvent.setup();
        render(<MessageInput roomId="room-1" />);

        const fileInput = document.querySelector(
            'input[type="file"]',
        ) as HTMLInputElement;
        fireEvent.change(fileInput, {
            target: {
                files: [new File(["abc"], "nota.txt", { type: "text/plain" })],
            },
        });
        await screen.findByText("nota.txt");
        await user.click(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        );

        expect(
            await screen.findByText(
                "Sem conexão. Tente novamente quando estiver online.",
            ),
        ).toBeInTheDocument();
        expect(queuePendingMessage).not.toHaveBeenCalled();
        expect(socketMock.emit).not.toHaveBeenCalledWith(
            "message",
            expect.anything(),
            expect.anything(),
        );
    });

    it("restaura o texto e avisa erro quando o ack retorna erro", async () => {
        const user = userEvent.setup();
        const onOptimisticFailed = vi.fn();
        let ackCallback:
            | ((response: { error?: string; code?: string }) => void)
            | undefined;
        socketMock.emit.mockImplementation((...args: unknown[]) => {
            const callback = args[args.length - 1];
            if (args[0] === "message" && typeof callback === "function") {
                ackCallback = callback as typeof ackCallback;
            }
        });
        render(
            <MessageInput
                roomId="room-1"
                onOptimisticFailed={onOptimisticFailed}
            />,
        );

        const textbox = screen.getByRole("textbox", {
            name: "Escrever mensagem",
        });
        await user.type(textbox, "falha");
        await user.click(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        );
        await waitFor(() => expect(ackCallback).toBeDefined());

        await act(async () => {
            ackCallback!({ error: "Failed to send message." });
        });

        const messageCall = socketMock.emit.mock.calls.find(
            ([event]) => event === "message",
        );
        const clientMessageId = (
            messageCall?.[1] as { clientMessageId: string }
        ).clientMessageId;
        expect(onOptimisticFailed).toHaveBeenCalledWith(clientMessageId);
        await waitFor(() =>
            expect(showToastMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "error",
                    message: "Não foi possível enviar a mensagem.",
                }),
            ),
        );
        expect(textbox).toHaveValue("falha");
    });

    it("faz upload de anexo e envia a mensagem com os arquivos retornados", async () => {
        apiPostMock.mockResolvedValue({
            data: {
                files: [
                    {
                        url: "https://cdn.example.com/nota.txt",
                        filename: "nota.txt",
                        mimetype: "text/plain",
                        size: 3,
                        publicId: "p1",
                    },
                ],
            },
        });
        const user = userEvent.setup();
        const onOptimistic = vi.fn();
        render(
            <MessageInput
                roomId="room-1"
                onOptimisticMessage={onOptimistic}
            />,
        );

        const fileInput = document.querySelector(
            'input[type="file"]',
        ) as HTMLInputElement;
        fireEvent.change(fileInput, {
            target: {
                files: [new File(["abc"], "nota.txt", { type: "text/plain" })],
            },
        });
        await screen.findByText("nota.txt");
        await user.type(
            screen.getByRole("textbox", { name: "Escrever mensagem" }),
            "segue anexo",
        );
        await user.click(
            screen.getByRole("button", { name: "Enviar mensagem" }),
        );

        await waitFor(() =>
            expect(apiPostMock).toHaveBeenCalledWith(
                "/messages/room-1/attachments",
                expect.any(FormData),
                expect.objectContaining({
                    headers: { "Content-Type": "multipart/form-data" },
                }),
            ),
        );
        await waitFor(() =>
            expect(socketMock.emit).toHaveBeenCalledWith(
                "message",
                expect.objectContaining({
                    roomId: "room-1",
                    content: "segue anexo",
                    attachments: [
                        expect.objectContaining({
                            url: "https://cdn.example.com/nota.txt",
                            filename: "nota.txt",
                        }),
                    ],
                }),
                expect.any(Function),
            ),
        );
        expect(onOptimistic.mock.calls[0][0].attachments).toEqual([
            {
                url: "https://cdn.example.com/nota.txt",
                filename: "nota.txt",
                mimetype: "text/plain",
                size: 3,
                publicId: "p1",
            },
        ]);
    });

    it("desabilita o campo quando a conversa está bloqueada", () => {
        render(<MessageInput roomId="room-1" isBlocked />);

        expect(
            screen.getByRole("textbox", { name: "Escrever mensagem" }),
        ).toBeDisabled();
    });
});
