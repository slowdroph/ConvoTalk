import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const MAX_RECORDING_MS = 60_000;

export function formatDuration(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

interface UseAudioRecorderOptions {
    onFinish: (blob: Blob) => void;
}

export function useAudioRecorder({ onFinish }: UseAudioRecorderOptions) {
    const { t } = useTranslation("chat");
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const mimeTypeRef = useRef("");
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const onFinishRef = useRef(onFinish);
    const abortRef = useRef(false);
    const [elapsed, setElapsed] = useState(0);
    const [error, setError] = useState("");
    const [isRecording, setIsRecording] = useState(false);

    useEffect(() => {
        onFinishRef.current = onFinish;
    }, [onFinish]);

    const stop = useCallback((finish: boolean) => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        const recorder = mediaRecorderRef.current;
        if (!recorder) {
            abortRef.current = true;
            setIsRecording(false);
            return;
        }
        if (recorder.state === "inactive") return;
        recorder.onstop = () => {
            streamRef.current?.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
            mediaRecorderRef.current = null;
            if (finish) {
                const blob = new Blob(chunksRef.current, {
                    type: mimeTypeRef.current,
                });
                chunksRef.current = [];
                onFinishRef.current(blob);
            } else {
                chunksRef.current = [];
            }
            setIsRecording(false);
        };
        recorder.stop();
    }, []);

    const start = useCallback(async () => {
        if (mediaRecorderRef.current) return;
        abortRef.current = false;
        setError("");
        setElapsed(0);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
            });
            if (abortRef.current || mediaRecorderRef.current) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }
            streamRef.current = stream;
            const mimeType = MediaRecorder.isTypeSupported(
                "audio/webm;codecs=opus",
            )
                ? "audio/webm;codecs=opus"
                : "audio/webm";
            mimeTypeRef.current = mimeType;
            const recorder = new MediaRecorder(stream, { mimeType });
            mediaRecorderRef.current = recorder;
            chunksRef.current = [];
            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) chunksRef.current.push(event.data);
            };
            recorder.start();
            setIsRecording(true);
            timerRef.current = setInterval(() => {
                setElapsed((previous) => {
                    if (previous + 1000 >= MAX_RECORDING_MS) {
                        stop(true);
                        return MAX_RECORDING_MS;
                    }
                    return previous + 1000;
                });
            }, 1000);
        } catch {
            if (abortRef.current) return;
            setError(t("recorder.micError"));
            setIsRecording(false);
        }
    }, [stop, t]);

    const cancel = useCallback(() => stop(false), [stop]);

    useEffect(() => {
        return () => {
            stop(false);
        };
    }, [stop]);

    return { start, stop, cancel, isRecording, elapsed, error };
}