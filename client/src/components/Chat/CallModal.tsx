import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CallPhase, CallType } from "../../hooks/useWebRTC";
import Avatar from "../ui/Avatar";
import Modal from "../ui/Modal";
import { focusRingClasses } from "../ui/buttonStyles";

function CallDuration({ startTime }: { startTime: number }) {
    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setElapsed(Math.floor((Date.now() - startTime) / 1000));
        }, 1000);
        return () => clearInterval(interval);
    }, [startTime]);

    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    const pad = (n: number) => n.toString().padStart(2, "0");

    return (
        <span className="text-on-surface-variant text-sm">
            {pad(minutes)}:{pad(seconds)}
        </span>
    );
}

function VideoView({
    stream,
    muted,
    className,
}: {
    stream: MediaStream | null;
    muted?: boolean;
    className?: string;
}) {
    const ref = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (ref.current) {
            ref.current.srcObject = stream;
        }
    }, [stream]);

    return (
        <video
            ref={ref}
            autoPlay
            playsInline
            muted={muted}
            className={className}
        />
    );
}

function ControlButton({
    onClick,
    active,
    danger,
    autoFocus,
    label,
    children,
}: {
    onClick: () => void;
    active?: boolean;
    danger?: boolean;
    autoFocus?: boolean;
    label: string;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            data-autofocus={autoFocus ? "true" : undefined}
            className={`flex h-14 w-14 items-center justify-center rounded-full transition-colors ${focusRingClasses} ${
                danger
                    ? "bg-danger text-on-danger hover:bg-danger-hover"
                    : active
                      ? "bg-background-container-highest text-on-surface hover:bg-background-container-high"
                      : "bg-background-container text-on-surface hover:bg-background-container-high"
            }`}
        >
            {children}
        </button>
    );
}

interface CallModalProps {
    phase: CallPhase;
    callType: CallType;
    remoteName: string;
    remoteAvatar?: string;
    localName?: string;
    localAvatar?: string;
    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    muted: boolean;
    cameraOff: boolean;
    isOtherOnline: boolean;
    callStartTime: number | null;
    onAccept: () => void;
    onReject: () => void;
    onEnd: () => void;
    onToggleMute: () => void;
    onToggleCamera: () => void;
}

export default function CallModal({
    phase,
    callType,
    remoteName,
    remoteAvatar,
    localName,
    localAvatar,
    localStream,
    remoteStream,
    muted,
    cameraOff,
    isOtherOnline,
    callStartTime,
    onAccept,
    onReject,
    onEnd,
    onToggleMute,
    onToggleCamera,
}: CallModalProps) {
    const { t } = useTranslation("chat");
    const audioRef = useRef<HTMLAudioElement>(null);

    useEffect(() => {
        if (audioRef.current && remoteStream && callType === "audio") {
            audioRef.current.srcObject = remoteStream;
        }
    }, [remoteStream, callType]);

    if (phase === "idle") return null;

    const isVideo = callType === "video";
    const hasRemote = Boolean(remoteStream);
    const isConnected = phase === "active" || phase === "connecting";
    const phaseLabel =
        phase === "incoming"
            ? t(isVideo ? "call.incomingVideo" : "call.incomingAudio")
            : phase === "outgoing"
              ? isOtherOnline
                  ? t("call.calling")
                  : t("call.unavailable")
              : phase === "connecting"
                ? t("call.connecting")
                : t("call.active");
    const handleClose = () => {
        if (phase === "incoming") {
            onReject();
        } else {
            onEnd();
        }
    };

    return (
        <Modal
            open
            onClose={handleClose}
            variant="fullscreen"
            label={`${phaseLabel} - ${remoteName}`}
            layerClassName="bg-background/95"
            panelClassName="text-on-surface"
        >
            <audio ref={audioRef} autoPlay playsInline className="hidden" />
            {/* Video remote */}
            {isConnected && isVideo ? (
                <div className="flex-1 min-h-0 relative bg-overlay overflow-hidden">
                    {hasRemote ? (
                        <>
                            <VideoView
                                stream={remoteStream}
                                className="w-full h-full object-contain"
                            />
                            <span
                                role="status"
                                aria-live="polite"
                                className="sr-only"
                            >
                                {phase === "active"
                                    ? t("call.active")
                                    : t("call.connecting")}
                            </span>
                        </>
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-4">
                            <Avatar
                                src={remoteAvatar}
                                name={remoteName}
                                size="lg"
                            />
                            <p className="text-on-surface text-lg font-semibold">
                                {remoteName}
                            </p>
                            <p
                                role="status"
                                aria-live="polite"
                                className="text-on-surface-variant text-sm"
                            >
                                {t("call.connecting")}
                            </p>
                        </div>
                    )}
                    <div className="absolute bottom-4 right-4 w-28 h-20 sm:w-32 sm:h-24 rounded-lg overflow-hidden border-2 border-outline">
                        {localStream && !cameraOff ? (
                            <VideoView
                                stream={localStream}
                                muted
                                className="w-full h-full object-cover scale-x-[-1]"
                            />
                        ) : (
                            <div className="w-full h-full bg-background-container flex items-center justify-center">
                                <Avatar
                                    src={localAvatar}
                                    name={localName ?? t("call.you")}
                                    size="sm"
                                />
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6">
                    <Avatar src={remoteAvatar} name={remoteName} size="lg" />
                    <div className="text-center">
                        <p className="text-on-surface text-xl font-semibold">
                            {remoteName}
                        </p>
                        {phase === "incoming" && (
                            <p
                                role="status"
                                aria-live="polite"
                                className="text-on-surface-variant text-sm mt-1"
                            >
                                {t(
                                    isVideo
                                        ? "call.incomingVideo"
                                        : "call.incomingAudio",
                                )}
                            </p>
                        )}
                        {phase === "outgoing" && (
                            <p
                                role="status"
                                aria-live="polite"
                                className="text-on-surface-variant text-sm mt-1"
                            >
                                {isOtherOnline
                                    ? t("call.calling")
                                    : t("call.unavailable")}
                            </p>
                        )}
                        {phase === "connecting" && (
                            <p
                                role="status"
                                aria-live="polite"
                                className="text-on-surface-variant text-sm mt-1"
                            >
                                {t("call.connecting")}
                            </p>
                        )}
                        {phase === "active" && (
                            <p className="text-on-surface-variant text-sm mt-1">
                                <span role="status" aria-live="polite">
                                    {t("call.active")}
                                </span>{" "}
                                {callStartTime && (
                                    <CallDuration startTime={callStartTime} />
                                )}
                            </p>
                        )}
                    </div>
                    {isConnected && !isVideo && (
                        <div className="flex items-end gap-1 h-12" aria-hidden>
                            {Array.from({ length: 18 }).map((_, i) => (
                                <span
                                    key={i}
                                    className="w-1 rounded-full bg-primary animate-pulse"
                                    style={{
                                        height: `${20 + ((i * 17) % 28)}px`,
                                        animationDelay: `${i * 60}ms`,
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Controls */}
            <div className="flex items-center justify-center gap-4 px-4 pt-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] shrink-0">
                {phase === "incoming" ? (
                    <>
                        <ControlButton
                            onClick={onReject}
                            danger
                            label={t("call.reject")}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-6 w-6"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M6 18L18 6M6 6l12 12"
                                />
                            </svg>
                        </ControlButton>
                        <ControlButton
                            onClick={onAccept}
                            label={t("call.accept")}
                            active
                            autoFocus
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-6 w-6"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M3 5a2 2 0 012-2h2.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                                />
                            </svg>
                        </ControlButton>
                    </>
                ) : (
                    <>
                        {isConnected && (
                            <>
                                <ControlButton
                                    onClick={onToggleMute}
                                    active={muted}
                                    label={
                                        muted ? t("call.unmute") : t("call.mute")
                                    }
                                >
                                    {muted ? (
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className="h-6 w-6"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                                            />
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M16.5 15.5a4 4 0 000-7M19 11a4 4 0 010 3"
                                            />
                                        </svg>
                                    ) : (
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className="h-6 w-6"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M19 11a7 7 0 01-14 0m7 7v4m-4 0h8M12 11a2 2 0 002-2V6a2 2 0 10-4 0v3a2 2 0 002 2z"
                                            />
                                        </svg>
                                    )}
                                </ControlButton>
                                {isVideo && (
                                    <ControlButton
                                        onClick={onToggleCamera}
                                        active={cameraOff}
                                        label={
                                            cameraOff
                                                ? t("call.cameraOn")
                                                : t("call.cameraOff")
                                        }
                                    >
                                        {cameraOff ? (
                                            <svg
                                                xmlns="http://www.w3.org/2000/svg"
                                                className="h-6 w-6"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={2}
                                                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                                                />
                                            </svg>
                                        ) : (
                                            <svg
                                                xmlns="http://www.w3.org/2000/svg"
                                                className="h-6 w-6"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={2}
                                                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                                                />
                                                <line
                                                    x1="3"
                                                    y1="3"
                                                    x2="21"
                                                    y2="21"
                                                />
                                            </svg>
                                        )}
                                    </ControlButton>
                                )}
                            </>
                        )}
                        <ControlButton
                            onClick={onEnd}
                            danger
                            autoFocus
                            label={t("call.end")}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-6 w-6 rotate-[135deg]"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"
                                />
                            </svg>
                        </ControlButton>
                    </>
                )}
            </div>
        </Modal>
    );
}
