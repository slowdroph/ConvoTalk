import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThreadPanel from "../../components/Chat/ThreadPanel";
import api from "../../services/api";
import i18n from "../../i18n";
import type { Message } from "../../types";

type BubbleProps = {
    message: Message;
    onDelete: (messageId: string, forMe?: boolean) => void;
    isPinned: boolean;
};

const { bubbleProps, socketState } = vi.hoisted(() => ({
    bubbleProps: [] as BubbleProps[],
    socketState: { socket: null as unknown },
}));

vi.mock("../../components/Chat/MessageBubble", async () => {
    const React = await import("react");
    return {
        default: (props: BubbleProps) => {
            bubbleProps.push(props);
            return React.createElement(
                "div",
                { "data-testid": `bubble-${props.message._id}` },
                props.message.content,
            );
        },
    };
});

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ socket: socketState.socket }),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: { _id: "me", name: "Eu" } }),
}));

const getMock = vi.mocked(api.get);
const originalRaf = window.requestAnimationFrame;

type Handler = (payload?: unknown) => void;

function createSocket() {
    const handlers: Record<string, Handler> = {};
    return {
        socket: {
            on: vi.fn((event: string, handler: Handler) => {
                handlers[event] = handler;
            }),
            off: vi.fn((event: string) => {
                delete handlers[event];
            }),
        },
        handlers,
        async trigger(event: string, payload?: unknown) {
            await act(async () => {
                handlers[event]?.(payload);
            });
        },
    };
}

function message(
    id: string,
    content: string,
    overrides: Partial<Message> = {},
): Message {
    return {
        _id: id,
        room: "r1",
        sender: { _id: "u1", name: "Ana", avatar: "" },
        content,
        type: "text",
        createdAt: "2026-06-15T12:00:00.000Z",
        ...overrides,
    } as Message;
}

function latestBubble(id: string) {
    return bubbleProps.filter((props) => props.message._id === id).at(-1);
}

beforeEach(() => {
    vi.clearAllMocks();
    bubbleProps.length = 0;
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
    });
});

afterEach(() => {
    window.requestAnimationFrame = originalRaf;
    socketState.socket = null;
});

describe("ThreadPanel", () => {
    it("carrega respostas, aplica eventos do socket e exclui na thread", async () => {
        const parent = message("p1", "Pai");
        const reply1 = message("r1", "Resposta 1");
        const reply2 = message("r2", "Resposta 2");
        getMock.mockResolvedValueOnce({
            data: { replies: [reply1, reply2] },
        } as never);
        const fakeSocket = createSocket();
        socketState.socket = fakeSocket.socket;
        const onClose = vi.fn();
        const onDeleteMessage = vi.fn();
        const onEditMessage = vi.fn();
        render(
            <ThreadPanel
                roomId="r1"
                roomType="group"
                parent={parent}
                onClose={onClose}
                onReply={vi.fn()}
                onDeleteMessage={onDeleteMessage}
                onEditMessage={onEditMessage}
                onToggleReaction={vi.fn()}
                isPinned={() => true}
            />,
        );

        expect(screen.getByText("Pai")).toBeInTheDocument();
        expect(await screen.findByText("Resposta 1")).toBeInTheDocument();
        expect(getMock).toHaveBeenCalledWith("/messages/r1/thread/p1");

        fireEvent.click(
            screen.getByRole("button", { name: i18n.t("chat:thread.close") }),
        );
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(latestBubble("p1")?.isPinned).toBe(true);

        const reply3 = message("r3", "Resposta 3");
        await fakeSocket.trigger("thread_reply", {
            parentId: "outro",
            message: message("r4", "Ignorada"),
        });
        expect(screen.queryByTestId("bubble-r4")).not.toBeInTheDocument();
        await fakeSocket.trigger("thread_reply", {
            parentId: "p1",
            message: reply3,
        });
        await fakeSocket.trigger("thread_reply", {
            parentId: "p1",
            message: reply3,
        });
        expect(screen.getAllByTestId("bubble-r3")).toHaveLength(1);

        await fakeSocket.trigger("message_edited", {
            messageId: "p1",
            content: "Pai editado",
            updatedAt: "2026-06-15T12:10:00.000Z",
        });
        expect(onEditMessage).toHaveBeenCalledWith("p1", "Pai editado");

        await fakeSocket.trigger("message_edited", {
            messageId: "r1",
            content: "Editada",
            updatedAt: "2026-06-15T12:11:00.000Z",
        });
        expect(latestBubble("r1")?.message.content).toBe("Editada");
        expect(latestBubble("r1")?.message.edited).toBe(true);

        await fakeSocket.trigger("reaction_updated", {
            messageId: "r1",
            reactions: { "👍": ["me"] },
        });
        expect(latestBubble("r1")?.message.reactions).toEqual({
            "👍": ["me"],
        });

        await fakeSocket.trigger("message_deleted", "r2");
        expect(screen.queryByTestId("bubble-r2")).not.toBeInTheDocument();

        act(() => {
            latestBubble("r1")?.onDelete("r1", false);
        });
        expect(screen.queryByTestId("bubble-r1")).not.toBeInTheDocument();
        expect(onDeleteMessage).toHaveBeenCalledWith("r1", false);

        act(() => {
            latestBubble("r3")?.onDelete("r3", true);
        });
        expect(screen.queryByTestId("bubble-r3")).not.toBeInTheDocument();
        expect(onDeleteMessage).toHaveBeenCalledWith("r3", true);

        await fakeSocket.trigger("message_edited", {
            messageId: "r9",
            content: "sem alvo",
        });
        await fakeSocket.trigger("reaction_updated", {
            messageId: "r9",
            reactions: {},
        });
    });

    it("mostra erro e estado vazio quando não há respostas", async () => {
        const parent = message("p1", "Pai");
        getMock.mockRejectedValueOnce(new Error("falhou"));
        const { rerender } = render(
            <ThreadPanel
                roomId="r1"
                roomType="direct"
                parent={parent}
                onClose={vi.fn()}
                onReply={vi.fn()}
                onDeleteMessage={vi.fn()}
                onEditMessage={vi.fn()}
                onToggleReaction={vi.fn()}
            />,
        );
        expect(
            await screen.findByText(i18n.t("chat:thread.loadError")),
        ).toBeInTheDocument();

        getMock.mockResolvedValueOnce({ data: { replies: [] } } as never);
        const emptyParent = message("p2", "Outro pai");
        rerender(
            <ThreadPanel
                roomId="r1"
                roomType="direct"
                parent={emptyParent}
                onClose={vi.fn()}
                onReply={vi.fn()}
                onDeleteMessage={vi.fn()}
                onEditMessage={vi.fn()}
                onToggleReaction={vi.fn()}
            />,
        );
        expect(
            await screen.findByText(i18n.t("chat:thread.empty")),
        ).toBeInTheDocument();
        await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    });
});
