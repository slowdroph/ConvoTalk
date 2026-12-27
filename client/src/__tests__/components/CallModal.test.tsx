import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CallModal from "../../components/Chat/CallModal";

const baseProps = {
    phase: "idle" as const,
    callType: "video" as const,
    remoteName: "Maria",
    remoteAvatar: "",
    localName: "João",
    localAvatar: "",
    localStream: null,
    remoteStream: null,
    muted: false,
    cameraOff: false,
    isOtherOnline: true,
    callStartTime: null,
    onAccept: vi.fn(),
    onReject: vi.fn(),
    onEnd: vi.fn(),
    onToggleMute: vi.fn(),
    onToggleCamera: vi.fn(),
};

beforeEach(() => {
    vi.clearAllMocks();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("CallModal", () => {
    it("não renderiza em idle", () => {
        const { container } = render(<CallModal {...baseProps} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("atende chamada recebida de áudio com aceitar e recusar", () => {
        const props = {
            ...baseProps,
            phase: "incoming" as const,
            callType: "audio" as const,
        };
        render(<CallModal {...props} />);

        expect(screen.getByText("Maria")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
        fireEvent.click(screen.getByRole("button", { name: "Recusar" }));
        expect(props.onAccept).toHaveBeenCalledTimes(1);
        expect(props.onReject).toHaveBeenCalledTimes(1);
    });

    it("informa indisponibilidade ao ligar para contato offline", () => {
        render(
            <CallModal
                {...baseProps}
                phase="outgoing"
                isOtherOnline={false}
            />,
        );
        expect(screen.getByText(/indisponível/i)).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Encerrar" }),
        ).toBeInTheDocument();
    });

    it("exibe vídeo e controles durante chamada ativa", () => {
        const props = {
            ...baseProps,
            phase: "active" as const,
            localStream: {} as MediaStream,
            remoteStream: {} as MediaStream,
            muted: true,
            cameraOff: true,
            callStartTime: Date.now(),
        };
        const { container } = render(<CallModal {...props} />);

        expect(container.querySelectorAll("video")).toHaveLength(1);
        fireEvent.click(
            screen.getByRole("button", { name: "Ligar câmera" }),
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Ativar microfone" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
        expect(props.onToggleCamera).toHaveBeenCalledTimes(1);
        expect(props.onToggleMute).toHaveBeenCalledTimes(1);
        expect(props.onEnd).toHaveBeenCalledTimes(1);
    });

    it("exibe duração em chamada de áudio ativa", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
        render(
            <CallModal
                {...baseProps}
                phase="active"
                callType="audio"
                localStream={{} as MediaStream}
                remoteStream={{} as MediaStream}
                callStartTime={Date.now()}
            />,
        );

        expect(screen.getByText("00:00")).toBeInTheDocument();
        act(() => {
            vi.advanceTimersByTime(61_000);
        });
        expect(screen.getByText("01:01")).toBeInTheDocument();
        expect(screen.getByText(/em chamada/i)).toBeInTheDocument();
    });

    it("exibe placeholder de vídeo e áudio em conexão", () => {
        const { container, rerender } = render(
            <CallModal
                {...baseProps}
                phase="connecting"
                localName={undefined}
            />,
        );
        expect(screen.getByText(/conectando/i)).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Silenciar" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Desligar câmera" }),
        ).toBeInTheDocument();

        rerender(
            <CallModal
                {...baseProps}
                phase="connecting"
                callType="audio"
                localStream={{} as MediaStream}
            />,
        );
        expect(container.querySelectorAll("video")).toHaveLength(0);
        expect(
            screen.getByRole("button", { name: "Silenciar" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Desligar câmera" }),
        ).not.toBeInTheDocument();
    });
});
