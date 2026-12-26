import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Socket } from "socket.io-client";
import { useChatSocket } from "../../hooks/useChatSocket";
import type { Message } from "../../types";

function createFakeSocket() {
    const handlers: Record<string, (...args: unknown[]) => void> = {};
    const socket = {
        on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
            handlers[event] = handler;
        }),
        off: vi.fn((event: string, handler?: (...args: unknown[]) => void) => {
            if (!handler || handlers[event] === handler) {
                delete handlers[event];
            }
        }),
        emit: vi.fn(),
        handlers,
    };
    return socket;
}

function makeMessage(overrides: Partial<Message> = {}): Message {
    return {
        _id: "m1",
        sender: {
            _id: "other",
            name: "Outro",
            avatar: "",
            status: "",
        },
        content: "oi",
        room: "room-1",
        deleted: false,
        edited: false,
        reactions: {},
        attachments: [],
        readBy: [],
        createdAt: "2026-01-01T00:00:00.000Z",
        ...overrides,
    };
}

type FakeSocket = ReturnType<typeof createFakeSocket>;

function setup(
    options: {
        socket?: FakeSocket;
        roomId?: string;
        currentUserId?: string | null;
        initialMessages?: Message[];
        initialPinnedMessageIds?: string[];
        onError?: (message: string) => void;
    } = {},
) {
    const socket = options.socket ?? createFakeSocket();
    const onError = options.onError ?? vi.fn();
    const hook = renderHook(
        ({
            roomId = options.roomId ?? "room-1",
            currentUserId =
                options.currentUserId === undefined
                    ? "me"
                    : options.currentUserId,
        }: {
            roomId?: string;
            currentUserId?: string | null;
        }) =>
            useChatSocket({
                socket: socket as unknown as Socket,
                roomId,
                currentUserId,
                onError,
                initialMessages: options.initialMessages,
                initialPinnedMessageIds: options.initialPinnedMessageIds,
            }),
        {
            initialProps: {
                roomId: options.roomId ?? "room-1",
                currentUserId:
                    options.currentUserId === undefined
                        ? "me"
                        : options.currentUserId,
            },
        },
    );
    return { socket, onError, ...hook };
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("useChatSocket", () => {
    it("entra na sala, registra listeners e limpa tudo ao desmontar", () => {
        const { socket, result, unmount, rerender } = setup();

        expect(socket.emit).toHaveBeenCalledWith("join", "room-1");
        const registered = socket.on.mock.calls.map(([event]) => event);
        expect(registered).toEqual(
            expect.arrayContaining([
                "message",
                "typing",
                "message_deleted",
                "message_deleted_for_me",
                "message_edited",
                "reaction_updated",
                "message_pinned",
                "message_unpinned",
                "conversation_cleared",
                "messages_read",
            ]),
        );
        expect(result.current.messages).toEqual([]);

        rerender({ roomId: "room-2", currentUserId: "me" });
        expect(socket.emit).toHaveBeenCalledWith("join", "room-2");
        expect(socket.off).toHaveBeenCalledWith(
            "message",
            expect.any(Function),
        );

        unmount();
        expect(socket.off).toHaveBeenCalledWith(
            "messages_read",
            expect.any(Function),
        );
    });

    it("adiciona mensagens da sala, ignora duplicadas/outras salas e reconcilia otimista", () => {
        const { socket, result } = setup({ initialPinnedMessageIds: ["p1"] });
        expect(result.current.pinnedMessageIds).toEqual(["p1"]);

        const first = makeMessage({ _id: "m1", content: "primeira" });
        act(() => socket.handlers.message(first));
        expect(result.current.messages).toHaveLength(1);
        expect(result.current.messages[0].content).toBe("primeira");

        act(() => socket.handlers.message(first));
        expect(result.current.messages).toHaveLength(1);

        act(() =>
            socket.handlers.message(
                makeMessage({ _id: "other-room", room: "room-2" }),
            ),
        );
        expect(result.current.messages).toHaveLength(1);

        const optimistic = makeMessage({
            _id: "temp-c1",
            sender: { _id: "me", name: "Eu", avatar: "", status: "" },
            content: "otimista",
            clientMessageId: "c1",
            status: "pending",
        });
        act(() => result.current.addOptimisticMessage(optimistic));
        expect(result.current.messages).toHaveLength(2);

        const confirmed = makeMessage({
            _id: "server-c1",
            sender: { _id: "me", name: "Eu", avatar: "", status: "" },
            content: "otimista",
            clientMessageId: "c1",
            status: "sent",
        });
        act(() => socket.handlers.message(confirmed));
        expect(result.current.messages).toHaveLength(2);
        expect(result.current.messages[1]._id).toBe("server-c1");
    });

    it("gerencia indicador de digitação sem duplicar usuários", () => {
        const { socket, result } = setup();

        act(() =>
            socket.handlers.typing({
                roomId: "room-1",
                userId: "u2",
                name: "Bia",
                avatar: "",
                isTyping: true,
            }),
        );
        expect(result.current.typingUsers).toEqual([
            { userId: "u2", name: "Bia", avatar: "" },
        ]);

        act(() =>
            socket.handlers.typing({
                roomId: "room-1",
                userId: "u2",
                name: "Bia",
                avatar: "",
                isTyping: true,
            }),
        );
        expect(result.current.typingUsers).toHaveLength(1);

        act(() =>
            socket.handlers.typing({
                roomId: "room-2",
                userId: "u3",
                name: "Caio",
                avatar: "",
                isTyping: true,
            }),
        );
        expect(result.current.typingUsers).toHaveLength(1);

        act(() =>
            socket.handlers.typing({
                roomId: "room-1",
                userId: "u2",
                name: "Bia",
                avatar: "",
                isTyping: false,
            }),
        );
        expect(result.current.typingUsers).toEqual([]);
    });

    it("aplica edição, reação, remoção, pinagem e limpeza no estado local", () => {
        const { socket, result } = setup({
            initialMessages: [
                makeMessage({ _id: "m1", content: "antiga" }),
                makeMessage({ _id: "m2", content: "segunda" }),
            ],
            initialPinnedMessageIds: ["p1"],
        });

        act(() =>
            socket.handlers.message_edited({
                messageId: "m1",
                content: "editada",
                updatedAt: "2026-01-02T00:00:00.000Z",
            }),
        );
        expect(result.current.messages[0]).toMatchObject({
            content: "editada",
            edited: true,
            updatedAt: "2026-01-02T00:00:00.000Z",
        });

        act(() =>
            socket.handlers.reaction_updated({
                messageId: "m1",
                reactions: { like: ["u2"] },
            }),
        );
        expect(result.current.messages[0].reactions).toEqual({ like: ["u2"] });

        act(() =>
            socket.handlers.message_pinned({
                roomId: "room-1",
                message: makeMessage({ _id: "m2" }),
                pinnedBy: "u2",
            }),
        );
        expect(result.current.pinnedMessageIds).toEqual(["p1", "m2"]);
        act(() =>
            socket.handlers.message_pinned({
                roomId: "room-1",
                message: makeMessage({ _id: "m2" }),
                pinnedBy: "u2",
            }),
        );
        expect(result.current.pinnedMessageIds).toEqual(["p1", "m2"]);

        act(() =>
            socket.handlers.message_unpinned({
                roomId: "room-2",
                messageId: "p1",
            }),
        );
        expect(result.current.pinnedMessageIds).toEqual(["p1", "m2"]);
        act(() =>
            socket.handlers.message_unpinned({
                roomId: "room-1",
                messageId: "p1",
            }),
        );
        expect(result.current.pinnedMessageIds).toEqual(["m2"]);

        act(() =>
            socket.handlers.message_deleted_for_me({
                messageId: "m1",
                roomId: "room-1",
                userId: "someone-else",
            }),
        );
        expect(result.current.messages).toHaveLength(2);
        act(() =>
            socket.handlers.message_deleted_for_me({
                messageId: "m1",
                roomId: "room-1",
                userId: "me",
            }),
        );
        expect(result.current.messages.map((m) => m._id)).toEqual(["m2"]);

        act(() => socket.handlers.message_deleted("m2"));
        expect(result.current.messages).toEqual([]);

        act(() => result.current.addOptimisticMessage(makeMessage({ _id: "m3" })));
        act(() =>
            socket.handlers.typing({
                roomId: "room-1",
                userId: "u2",
                name: "Bia",
                isTyping: true,
            }),
        );
        act(() =>
            socket.handlers.message_pinned({
                roomId: "room-1",
                message: makeMessage({ _id: "m4" }),
                pinnedBy: "u2",
            }),
        );
        act(() => socket.handlers.conversation_cleared({ roomId: "room-2" }));
        expect(result.current.messages).toHaveLength(1);
        expect(result.current.pinnedMessageIds).toEqual(["m2", "m4"]);
        expect(result.current.typingUsers).toHaveLength(1);

        act(() => socket.handlers.conversation_cleared({ roomId: "room-1" }));
        expect(result.current.messages).toEqual([]);
        expect(result.current.pinnedMessageIds).toEqual([]);
        expect(result.current.typingUsers).toEqual([]);
    });

    it("atualiza readBy ao receber messages_read", () => {
        const { socket, result } = setup({
            initialMessages: [
                makeMessage({ _id: "m1", readBy: ["u2"] }),
                makeMessage({ _id: "m2" }),
            ],
        });

        act(() =>
            socket.handlers.messages_read({
                messageIds: ["m1", "m2"],
                userId: "u2",
            }),
        );

        expect(result.current.messages[0].readBy).toEqual(["u2"]);
        expect(result.current.messages[1].readBy).toEqual(["u2"]);
    });

    it("faz toggle otimista de reação e reverte em caso de erro", () => {
        const onError = vi.fn();
        const { socket, result } = setup({
            onError,
            initialMessages: [
                makeMessage({
                    _id: "m1",
                    reactions: { like: ["u2"] },
                }),
            ],
        });

        act(() => result.current.toggleReaction("m1", "like"));
        expect(result.current.messages[0].reactions).toEqual({
            like: ["u2", "me"],
        });
        const ack = socket.emit.mock.calls.find(
            ([event]) => event === "toggle_reaction",
        )?.[2] as (response?: { error?: string }) => void;
        expect(socket.emit).toHaveBeenCalledWith(
            "toggle_reaction",
            { messageId: "m1", roomId: "room-1", emoji: "like" },
            expect.any(Function),
        );

        act(() => ack({ error: "falhou" }));
        expect(onError).toHaveBeenCalledWith("falhou");
        expect(result.current.messages[0].reactions).toEqual({
            like: ["u2"],
        });

        act(() => result.current.toggleReaction("m1", "like"));
        const successAck = socket.emit.mock.calls.filter(
            ([event]) => event === "toggle_reaction",
        )[1][2] as (response?: { error?: string }) => void;
        act(() => successAck({}));
        expect(result.current.messages[0].reactions).toEqual({
            like: ["u2", "me"],
        });
    });

    it("não emite reação sem socket ou usuário e marca otimista como falha", () => {
        const noUser = setup({ currentUserId: null });
        act(() => noUser.result.current.toggleReaction("m1", "like"));
        expect(noUser.socket.emit).not.toHaveBeenCalledWith(
            "toggle_reaction",
            expect.anything(),
            expect.anything(),
        );

        const { result } = setup({
            initialMessages: [
                makeMessage({
                    _id: "temp-c1",
                    clientMessageId: "c1",
                    status: "pending",
                }),
            ],
        });
        act(() => result.current.markOptimisticFailed("c1"));
        expect(result.current.messages[0].status).toBe("failed");
    });
});
