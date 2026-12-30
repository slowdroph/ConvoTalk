import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatWindow from "../../components/Chat/ChatWindow";
import api from "../../services/api";
import type { Message } from "../../types";

const socket = {
    emit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    connected: true,
};

const messages = [
    {
        _id: "m1",
        sender: { _id: "other", name: "Outro", avatar: "" },
        content: "não lida",
        readBy: [],
    },
    {
        _id: "m2",
        sender: { _id: "me", name: "Eu", avatar: "" },
        content: "minha",
        readBy: [],
    },
    {
        _id: "m3",
        sender: { _id: "other", name: "Outro", avatar: "" },
        content: "já lida",
        readBy: ["me"],
    },
] as unknown as Message[];

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ socket, onlineUsers: [], connected: true }),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ user: { _id: "me", name: "Eu" } }),
}));

vi.mock("../../hooks/useCacheScope", () => ({
    useCacheScope: () => "me",
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock("../../hooks/useWebRTC", () => ({
    useWebRTC: () => ({
        phase: "idle",
        callType: null,
        localStream: null,
        remoteStream: null,
        muted: false,
        cameraOff: false,
        callStartTime: null,
        startCall: vi.fn(),
        endCall: vi.fn(),
        toggleMute: vi.fn(),
        toggleCamera: vi.fn(),
    }),
}));

vi.mock("../../hooks/useChatSocket", () => ({
    useChatSocket: () => ({
        messages,
        setMessages: vi.fn(),
        typingUsers: [],
        pinnedMessageIds: [],
        setPinnedMessageIds: vi.fn(),
        addOptimisticMessage: vi.fn(),
        markOptimisticFailed: vi.fn(),
        toggleReaction: vi.fn(),
    }),
}));

vi.mock("../../features/ai", () => ({
    AiComposerMenu: () => null,
    AssistantPanel: () => null,
    useAssistant: () => ({
        summary: null,
        suggestions: [],
        loading: false,
        error: null,
        summarize: vi.fn(),
        suggest: vi.fn(),
        clearError: vi.fn(),
    }),
}));

vi.mock("../../components/Chat/ChatHeader", () => ({ default: () => null }));
vi.mock("../../components/Chat/MessageList", () => ({ default: () => null }));
vi.mock("../../components/Chat/MessageInput", () => ({ default: () => null }));
vi.mock("../../components/Chat/MessageSearch", () => ({ default: () => null }));
vi.mock("../../components/Chat/ExportDialog", () => ({ default: () => null }));
vi.mock("../../components/Chat/GroupSettings", () => ({ default: () => null }));
vi.mock("../../components/Chat/GroupInfoModal", () => ({ default: () => null }));
vi.mock("../../components/Chat/ThreadPanel", () => ({ default: () => null }));
vi.mock("../../components/Chat/PinnedMessagesDialog", () => ({
    default: () => null,
}));
vi.mock("../../components/ui/ConfirmDialog", () => ({ default: () => null }));

vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => vi.fn(),
}));

vi.mock("../../services/api", () => ({
    default: { get: vi.fn(), post: vi.fn() },
}));

const apiGetMock = api.get as unknown as ReturnType<typeof vi.fn>;
const apiPostMock = api.post as unknown as ReturnType<typeof vi.fn>;

describe("ChatWindow read_messages", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        socket.emit.mockReset();
        apiGetMock.mockReset();
        apiPostMock.mockReset();
        apiGetMock.mockResolvedValue({
            data: { messages: [], hasMore: false },
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("mantém o debounce de 800 ms para mensagens visíveis não lidas sem chamar REST de leitura", async () => {
        await act(async () => {
            render(
                <ChatWindow
                    roomId="room-a"
                    roomName="Sala A"
                    roomType="group"
                    participants={[
                        {
                            _id: "me",
                            name: "Eu",
                            avatar: "",
                            publicId: "ME",
                        },
                    ]}
                />,
            );
            await Promise.resolve();
        });

        await act(async () => {
            vi.advanceTimersByTime(799);
        });
        expect(socket.emit).not.toHaveBeenCalledWith(
            "read_messages",
            expect.anything(),
        );

        await act(async () => {
            vi.advanceTimersByTime(1);
        });
        expect(socket.emit).toHaveBeenCalledWith("read_messages", {
            roomId: "room-a",
            messageIds: ["m1"],
        });
        expect(apiPostMock).not.toHaveBeenCalled();
    });
});
