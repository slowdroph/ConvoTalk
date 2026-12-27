import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { Socket } from "socket.io-client";
import { useWebRTC, type CallType } from "../../hooks/useWebRTC";

const { incomingState, stopRingtoneMock } = vi.hoisted(() => ({
    incomingState: {
        pendingAcceptedCall: null as {
            callId: string;
            callerId: string;
            callType: "audio" | "video";
            roomId: string;
        } | null,
        setPendingAcceptedCall: vi.fn(),
    },
    stopRingtoneMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({
    default: { get: vi.fn() },
}));

vi.mock("../../utils/sound", () => ({
    stopRingtone: stopRingtoneMock,
}));

vi.mock("../../contexts/IncomingCallContext", () => ({
    useIncomingCall: () => incomingState,
}));

import api from "../../services/api";

const getMock = vi.mocked(api.get);

type Handler = (...args: unknown[]) => unknown;

function createSocket() {
    const handlers: Record<string, Handler> = {};
    const on = vi.fn((event: string, handler: Handler) => {
        handlers[event] = handler;
    });
    const off = vi.fn((event: string) => {
        delete handlers[event];
    });
    const emit = vi.fn();
    return {
        socket: {
            on,
            off,
            emit,
            connected: true,
        } as unknown as Socket,
        handlers,
        on,
        off,
        emit,
        async trigger(event: string, payload?: unknown) {
            await act(async () => {
                await handlers[event]?.(payload);
                await Promise.resolve();
            });
        },
        findEmit(event: string) {
            return emit.mock.calls.find(([name]) => name === event) as
                | unknown[]
                | undefined;
        },
    };
}

function createTracks() {
    const audio = {
        kind: "audio",
        enabled: true,
        stop: vi.fn(),
    };
    const video = {
        kind: "video",
        enabled: true,
        stop: vi.fn(),
    };
    const stream = {
        getTracks: () => [audio, video],
        getAudioTracks: () => [audio],
        getVideoTracks: () => [video],
    } as unknown as MediaStream;
    return { stream, audio, video };
}

class FakePeerConnection {
    static instances: FakePeerConnection[] = [];
    onicecandidate: ((event: unknown) => void) | null = null;
    ontrack: ((event: unknown) => void) | null = null;
    oniceconnectionstatechange: (() => void) | null = null;
    onconnectionstatechange: (() => void) | null = null;
    iceConnectionState = "new";
    connectionState = "new";
    localDescription: RTCSessionDescriptionInit = {
        type: "offer",
        sdp: "local",
    };
    senders: Array<{ track: unknown }> = [];
    setRemoteDescription = vi.fn(async () => {});
    setLocalDescription = vi.fn(async (description: RTCSessionDescriptionInit) => {
        this.localDescription = description;
    });
    createOffer = vi.fn(async (options?: RTCOfferOptions) => ({
        type: "offer" as const,
        sdp: options?.iceRestart ? "restart-offer" : "offer",
    }));
    createAnswer = vi.fn(async () => ({
        type: "answer" as const,
        sdp: "answer",
    }));
    addIceCandidate = vi.fn(async () => {});
    addTrack = vi.fn((track: unknown) => {
        this.senders.push({ track });
    });
    getSenders = () => this.senders;
    restartIce = vi.fn();
    close = vi.fn();

    config?: RTCConfiguration;

    constructor(config?: RTCConfiguration) {
        this.config = config;
        FakePeerConnection.instances.push(this);
    }
}

const originalPeerConnection = Object.getOwnPropertyDescriptor(
    globalThis,
    "RTCPeerConnection",
);
const originalMediaDevices = Object.getOwnPropertyDescriptor(
    navigator,
    "mediaDevices",
);

function installMediaDevices(getUserMedia: ReturnType<typeof vi.fn>) {
    Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia },
    });
}

const defaultCall: {
    callId: string;
    callerId: string;
    callType: CallType;
    roomId: string;
} = {
    callId: "call-1",
    callerId: "caller",
    callType: "audio",
    roomId: "room-1",
};

type NotifyFn = (
    type: "info" | "success" | "error",
    message: string,
) => void;

function renderWebRTC(
    socket: Socket,
    overrides: Partial<{
        roomId: string;
        currentUserId: string;
        otherUserId: string;
        onNotify: Mock<NotifyFn>;
    }> = {},
) {
    const onNotify: Mock<NotifyFn> = overrides.onNotify ?? vi.fn<NotifyFn>();
    const hook = renderHook(() =>
        useWebRTC({
            socket,
            roomId: overrides.roomId ?? "room-1",
            currentUserId: overrides.currentUserId ?? "me",
            otherUserId: overrides.otherUserId ?? "other",
            onNotify,
        }),
    );
    return { ...hook, onNotify };
}

beforeEach(() => {
    vi.clearAllMocks();
    FakePeerConnection.instances = [];
    incomingState.pendingAcceptedCall = null;
    incomingState.setPendingAcceptedCall.mockImplementation(() => {});
    getMock.mockResolvedValue({
        data: { urls: [], username: "", credential: "", ttl: 300 },
    });
    Object.defineProperty(globalThis, "RTCPeerConnection", {
        configurable: true,
        writable: true,
        value: FakePeerConnection,
    });
});

afterEach(() => {
    if (originalPeerConnection) {
        Object.defineProperty(
            globalThis,
            "RTCPeerConnection",
            originalPeerConnection,
        );
    } else {
        Reflect.deleteProperty(globalThis, "RTCPeerConnection");
    }
    if (originalMediaDevices) {
        Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
    } else {
        Reflect.deleteProperty(navigator, "mediaDevices");
    }
});

describe("useWebRTC", () => {
    it("busca credenciais TURN e tolera ausência ou falha", async () => {
        const { stream } = createTracks();
        const getUserMedia = vi.fn(async () => stream);
        installMediaDevices(getUserMedia);
        getMock.mockResolvedValueOnce({
            data: {
                urls: ["turn:turn.example:3478"],
                username: "user",
                credential: "pass",
                ttl: 300,
            },
        });
        const fakeSocket = createSocket();
        const { unmount } = renderWebRTC(fakeSocket.socket);
        await waitFor(() =>
            expect(getMock).toHaveBeenCalledWith("/webrtc/turn-credentials"),
        );
        await waitFor(() =>
            expect(FakePeerConnection.instances).toHaveLength(0),
        );
        unmount();

        getMock.mockRejectedValueOnce(new Error("offline"));
        const second = renderWebRTC(fakeSocket.socket);
        await waitFor(() =>
            expect(getMock).toHaveBeenCalledTimes(2),
        );
        second.unmount();
    });

    it("inicia chamada, aceita, troca mídia, pausa faixas e encerra", async () => {
        const { stream, audio, video } = createTracks();
        const getUserMedia = vi.fn(async () => stream);
        installMediaDevices(getUserMedia);
        const fakeSocket = createSocket();
        const { result, onNotify, unmount } = renderWebRTC(
            fakeSocket.socket,
        );

        await act(async () => {
            await result.current.startCall("video");
        });
        const initiate = fakeSocket.findEmit("call:initiate");
        expect(initiate?.[1]).toEqual({
            roomId: "room-1",
            calleeId: "other",
            callType: "video",
        });
        const initiateAck = initiate?.[2] as (response: {
            error?: string;
            callId?: string;
        }) => Promise<void>;
        await act(async () => {
            await initiateAck({ callId: "call-1" });
        });
        expect(result.current.phase).toBe("outgoing");
        expect(result.current.localStream).toBe(stream);
        expect(getUserMedia).toHaveBeenCalledWith({
            video: true,
            audio: true,
        });

        await fakeSocket.trigger("call:accepted", {
            callId: "call-1",
            roomId: "room-1",
            callType: "video",
        });
        expect(result.current.phase).toBe("connecting");
        expect(FakePeerConnection.instances).toHaveLength(1);
        const peer = FakePeerConnection.instances[0];
        expect(peer.addTrack).toHaveBeenCalledTimes(2);
        expect(peer.config?.iceServers?.[0]?.urls).toBe(
            "stun:stun.l.google.com:19302",
        );

        await fakeSocket.trigger("webrtc:ice-candidate", {
            callId: "call-1",
            roomId: "room-1",
            from: "other",
            payload: { candidate: "before-remote" },
        });
        expect(peer.addIceCandidate).not.toHaveBeenCalled();

        await fakeSocket.trigger("webrtc:answer", {
            callId: "call-1",
            roomId: "room-1",
            from: "other",
            payload: { type: "answer", sdp: "remote" },
        });
        expect(peer.setRemoteDescription).toHaveBeenCalledWith({
            type: "answer",
            sdp: "remote",
        });
        expect(peer.addIceCandidate).toHaveBeenCalledWith({
            candidate: "before-remote",
        });

        await fakeSocket.trigger("webrtc:ice-candidate", {
            callId: "call-1",
            roomId: "room-1",
            from: "other",
            payload: { candidate: "after-remote" },
        });
        expect(peer.addIceCandidate).toHaveBeenCalledTimes(2);

        await fakeSocket.trigger("webrtc:offer", {
            callId: "call-1",
            roomId: "room-1",
            from: "other",
            payload: { type: "offer", sdp: "remote-offer" },
        });
        expect(peer.createAnswer).toHaveBeenCalledTimes(1);
        const answerEmit = fakeSocket.findEmit("webrtc:answer");
        expect(answerEmit?.[1]).toEqual({
            callId: "call-1",
            targetId: "other",
            payload: { type: "answer", sdp: "answer" },
        });

        act(() => {
            peer.connectionState = "connected";
            peer.onconnectionstatechange?.();
        });
        expect(result.current.phase).toBe("active");
        expect(result.current.callStartTime).toBeTypeOf("number");

        act(() => {
            result.current.toggleMute();
            result.current.toggleCamera();
        });
        expect(audio.enabled).toBe(false);
        expect(video.enabled).toBe(false);
        expect(result.current.muted).toBe(true);
        expect(result.current.cameraOff).toBe(true);
        act(() => {
            result.current.toggleMute();
            result.current.toggleCamera();
        });
        expect(audio.enabled).toBe(true);
        expect(video.enabled).toBe(true);

        act(() => {
            result.current.endCall();
        });
        expect(fakeSocket.emit).toHaveBeenCalledWith("call:end", {
            callId: "call-1",
        });
        expect(peer.close).toHaveBeenCalled();
        expect(audio.stop).toHaveBeenCalled();
        expect(video.stop).toHaveBeenCalled();
        expect(result.current.phase).toBe("idle");
        expect(result.current.localStream).toBeNull();
        expect(onNotify).not.toHaveBeenCalled();
        unmount();
    });

    it("trata recusa, timeout de negociação, candidatos remotos e falhas de conexão", async () => {
        const { stream } = createTracks();
        installMediaDevices(vi.fn(async () => stream));
        const fakeSocket = createSocket();
        const first = renderWebRTC(fakeSocket.socket);

        await act(async () => {
            await first.result.current.startCall("audio");
        });
        fakeSocket.findEmit("call:initiate");
        await fakeSocket.trigger("webrtc:offer", {
            callId: "missing",
            roomId: "room-1",
            from: "other",
            payload: {},
        });
        await fakeSocket.trigger("call:rejected", {
            callId: "missing",
            roomId: "room-1",
        });
        expect(first.onNotify).not.toHaveBeenCalled();

        const initiate = fakeSocket.findEmit("call:initiate");
        const ack = initiate?.[2] as (response: {
            error?: string;
            callId?: string;
        }) => Promise<void>;
        await act(async () => {
            await ack({ error: "offline" });
        });
        expect(first.onNotify).toHaveBeenCalledWith("error", "offline");
        expect(first.result.current.phase).toBe("idle");

        await act(async () => {
            await first.result.current.startCall("audio");
        });
        const secondInitiate = fakeSocket.emit.mock.calls.filter(
            ([event]) => event === "call:initiate",
        )[1];
        const secondAck = secondInitiate[2] as (response: {
            error?: string;
            callId?: string;
        }) => Promise<void>;
        await act(async () => {
            await secondAck({ callId: "call-2" });
        });
        await fakeSocket.trigger("call:accepted", {
            callId: "call-2",
            roomId: "other-room",
            callType: "audio",
        });
        await fakeSocket.trigger("call:accepted", {
            callId: "call-2",
            roomId: "room-1",
            callType: "audio",
        });
        expect(first.result.current.phase).toBe("connecting");
        const peer = FakePeerConnection.instances[0];

        await fakeSocket.trigger("webrtc:offer", {
            callId: "call-2",
            roomId: "room-1",
            from: "caller",
            payload: { type: "offer", sdp: "o" },
        });
        expect(peer.setLocalDescription).toHaveBeenCalledTimes(1);
        await fakeSocket.trigger("webrtc:answer", {
            callId: "call-2",
            roomId: "room-1",
            from: "caller",
            payload: { type: "answer", sdp: "a" },
        });
        expect(peer.setRemoteDescription).toHaveBeenCalledTimes(2);

        act(() => {
            peer.iceConnectionState = "disconnected";
            peer.oniceconnectionstatechange?.();
        });
        expect(first.onNotify).toHaveBeenCalledWith(
            "info",
            expect.any(String),
        );

        act(() => {
            peer.iceConnectionState = "failed";
            peer.oniceconnectionstatechange?.();
        });
        expect(peer.restartIce).toHaveBeenCalledTimes(1);
        await waitFor(() =>
            expect(
                fakeSocket.emit.mock.calls.some(
                    ([event, payload]) =>
                        event === "webrtc:offer" &&
                        (payload as { payload?: { sdp?: string } })?.payload
                            ?.sdp === "restart-offer",
                ),
            ).toBe(true),
        );
        await waitFor(() => {
            act(() => {
                peer.iceConnectionState = "failed";
                peer.oniceconnectionstatechange?.();
            });
        });
        await act(async () => {
            peer.iceConnectionState = "failed";
            peer.oniceconnectionstatechange?.();
        });
        expect(first.onNotify).toHaveBeenCalledWith(
            "error",
            expect.any(String),
        );
        expect(first.result.current.phase).toBe("idle");

        first.unmount();
    });

    it("mostra timeout quando a conexão não é negociada", async () => {
        vi.useFakeTimers();
        const { stream } = createTracks();
        installMediaDevices(vi.fn(async () => stream));
        const fakeSocket = createSocket();
        const { result, onNotify, unmount } = renderWebRTC(fakeSocket.socket);
        await act(async () => {
            await result.current.startCall("audio");
        });
        const initiate = fakeSocket.findEmit("call:initiate");
        const ack = initiate?.[2] as (response: { callId?: string }) => Promise<void>;
        await act(async () => {
            await ack({ callId: "call-timeout" });
            await fakeSocket.handlers["call:accepted"]?.({
                callId: "call-timeout",
                roomId: "room-1",
                callType: "audio",
            });
        });
        expect(result.current.phase).toBe("connecting");
        await act(async () => {
            await vi.advanceTimersByTimeAsync(30_000);
        });
        expect(onNotify).toHaveBeenCalledWith("error", expect.any(String));
        expect(result.current.phase).toBe("idle");
        unmount();
        vi.useRealTimers();
    });

    it("mapeia erros de permissão e dispositivos ao capturar mídia", async () => {
        const fakeSocket = createSocket();
        const { result, onNotify, unmount } = renderWebRTC(
            fakeSocket.socket,
        );
        const scenarios: Array<{
            error: unknown;
            type: CallType;
            expectedKey: string;
            unavailable?: boolean;
        }> = [
            {
                error: new DOMException("negado", "NotAllowedError"),
                type: "video",
                expectedKey: "chat:webRTC.permissionDenied",
            },
            {
                error: new DOMException("sem câmera", "NotFoundError"),
                type: "video",
                expectedKey: "chat:webRTC.noDevicesVideo",
            },
            {
                error: new DOMException("sem mic", "NotFoundError"),
                type: "audio",
                expectedKey: "chat:webRTC.noDevicesAudio",
            },
            {
                error: new DOMException("ocupado", "NotReadableError"),
                type: "audio",
                expectedKey: "chat:webRTC.inUse",
            },
            {
                error: new Error("outro"),
                type: "audio",
                expectedKey: "chat:webRTC.genericDevice",
            },
            {
                error: new Error("without media"),
                type: "audio",
                expectedKey: "chat:webRTC.insecureContext",
                unavailable: true,
            },
        ];

        for (const scenario of scenarios) {
            if (scenario.unavailable) {
                Reflect.deleteProperty(navigator, "mediaDevices");
            } else {
                installMediaDevices(
                    vi.fn(async () => {
                        throw scenario.error;
                    }),
                );
            }
            fakeSocket.emit.mockClear();
            onNotify.mockClear();
            await act(async () => {
                await result.current.startCall(scenario.type);
            });
            const initiate = fakeSocket.findEmit("call:initiate");
            const ack = initiate?.[2] as (response: {
                callId?: string;
            }) => Promise<void>;
            await act(async () => {
                await ack({ callId: "failed-call" });
            });
            const expected = (
                await import("../../i18n")
            ).default.t(scenario.expectedKey);
            expect(onNotify).toHaveBeenCalledWith("error", expected);
            expect(fakeSocket.emit).toHaveBeenCalledWith("call:end", {
                callId: "failed-call",
            });
            act(() => {
                result.current.endCall();
            });
        }
        unmount();
    });

    it("aceita chamada recebida e trata erro de captura ou de call:accept", async () => {
        const { stream } = createTracks();
        const getUserMedia = vi.fn(async () => stream);
        installMediaDevices(getUserMedia);
        const fakeSocket = createSocket();
        const { result, onNotify, unmount } = renderWebRTC(
            fakeSocket.socket,
        );

        await act(async () => {
            await result.current.acceptCall({
                callId: "incoming-1",
                callerId: "caller",
                callType: "audio",
                roomId: "room-1",
            });
        });
        expect(result.current.phase).toBe("connecting");
        expect(fakeSocket.emit).toHaveBeenCalledWith(
            "call:accept",
            { callId: "incoming-1", calleeId: "me" },
            expect.any(Function),
        );
        expect(
            fakeSocket.emit.mock.calls.some(
                ([event]) => event === "webrtc:offer",
            ),
        ).toBe(true);
        const acceptCall = fakeSocket.emit.mock.calls.find(
            ([event]) => event === "call:accept",
        )?.[2] as (response: { error?: string }) => void;
        act(() => {
            acceptCall({ error: "recusada" });
        });
        expect(onNotify).toHaveBeenCalledWith("error", "recusada");
        expect(result.current.phase).toBe("idle");

        getUserMedia.mockRejectedValueOnce(
            new DOMException("negado", "NotAllowedError"),
        );
        onNotify.mockClear();
        await act(async () => {
            await result.current.acceptCall({
                callId: "incoming-2",
                callerId: "caller",
                callType: "video",
                roomId: "room-1",
            });
        });
        expect(onNotify).toHaveBeenCalledWith(
            "error",
            (await import("../../i18n")).default.t(
                "chat:webRTC.acceptFailed",
            ),
        );
        expect(result.current.phase).toBe("idle");

        await act(async () => {
            await result.current.acceptCall(null);
        });
        await act(async () => {
            result.current.rejectCall();
        });
        expect(result.current.phase).toBe("idle");
        unmount();
    });

    it("assume chamada aceita em outra sala e encerra ao desmontar", async () => {
        const { stream } = createTracks();
        installMediaDevices(vi.fn(async () => stream));
        const fakeSocket = createSocket();
        incomingState.pendingAcceptedCall = {
            callId: "cross-1",
            callerId: "caller",
            callType: "video",
            roomId: "room-1",
        };
        const { result, onNotify, unmount } = renderWebRTC(
            fakeSocket.socket,
        );
        await waitFor(() =>
            expect(result.current.phase).toBe("connecting"),
        );
        expect(incomingState.setPendingAcceptedCall).toHaveBeenCalledWith(null);
        expect(fakeSocket.emit).toHaveBeenCalledWith(
            "call:accept",
            { callId: "cross-1", calleeId: "me" },
            expect.any(Function),
        );
        expect(
            fakeSocket.emit.mock.calls.some(
                ([event]) => event === "webrtc:offer",
            ),
        ).toBe(true);

        const acceptCall = fakeSocket.emit.mock.calls.find(
            ([event]) => event === "call:accept",
        )?.[2] as (response: { error?: string }) => void;
        act(() => {
            acceptCall({ error: "falhou" });
        });
        expect(onNotify).toHaveBeenCalledWith("error", "falhou");
        expect(result.current.phase).toBe("idle");

        unmount();
    });

    it("trata falha ao capturar mídia em chamada aceita pendente", async () => {
        installMediaDevices(
            vi.fn(async () => {
                throw new DOMException("negado", "NotAllowedError");
            }),
        );
        const fakeSocket = createSocket();
        incomingState.pendingAcceptedCall = {
            callId: "cross-2",
            callerId: "caller",
            callType: "audio",
            roomId: "room-1",
        };
        const { result, unmount } = renderWebRTC(fakeSocket.socket);
        await waitFor(() =>
            expect(fakeSocket.emit).toHaveBeenCalledWith("call:end", {
                callId: "cross-2",
            }),
        );
        expect(result.current.phase).toBe("outgoing");
        unmount();
    });

    it("ignora ações sem socket ou outro usuário e limpa ao desmontar", async () => {
        const noopSocket = createSocket();
        const noOther = renderHook(() =>
            useWebRTC({
                socket: noopSocket.socket,
                roomId: "room-1",
                currentUserId: "me",
            }),
        );
        await act(async () => {
            await noOther.result.current.startCall("audio");
        });
        expect(noopSocket.emit).not.toHaveBeenCalledWith(
            "call:initiate",
            expect.anything(),
            expect.anything(),
        );
        noOther.unmount();

        const noSocket = renderHook(() =>
            useWebRTC({
                socket: null,
                roomId: "room-1",
                currentUserId: "me",
                otherUserId: "other",
            }),
        );
        await act(async () => {
            await noSocket.result.current.startCall("audio");
            await noSocket.result.current.acceptCall(defaultCall);
        });
        noSocket.unmount();
    });
});
