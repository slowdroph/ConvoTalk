import { useTranslation } from "react-i18next";

const bubbleLines = [
    { width: "70%", offset: 0 },
    { width: "50%", offset: 8 },
];

function ChatBubble({
    align = "left",
    tone = "muted",
    lines = bubbleLines,
}: {
    align?: "left" | "right";
    tone?: "muted" | "subtle";
    lines?: { width: string; offset: number }[];
}) {
    return (
        <div
            className={`rounded-xl px-4 py-3 shadow-lg ${
                align === "right"
                    ? "bg-primary"
                    : tone === "subtle"
                      ? "bg-surface-container-high"
                      : "bg-surface-container"
            }`}
        >
            <div className="space-y-2">
                {lines.map((line, i) => (
                    <div
                        key={i}
                        className={`h-2 rounded-full ${
                            align === "right"
                                ? "bg-on-primary/50"
                                : "bg-outline-variant"
                        }`}
                        style={{
                            width: line.width,
                            marginLeft:
                                align === "right" ? "auto" : line.offset,
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

function Avatar({
    className,
    tone = "primary",
}: {
    className?: string;
    tone?: "primary" | "accent";
}) {
    const from =
        tone === "accent"
            ? "var(--color-accent-gradient-from)"
            : "var(--color-primary-gradient-to)";
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            <defs>
                <linearGradient id="chatAvatarGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={from} />
                    <stop
                        offset="100%"
                        stopColor="var(--color-primary-active)"
                    />
                </linearGradient>
            </defs>
            <circle
                cx="12"
                cy="12"
                r="10"
                fill="url(#chatAvatarGrad)"
                stroke="var(--color-background)"
                strokeWidth="2.5"
            />
            <circle
                cx="12"
                cy="9.5"
                r="3"
                fill="var(--color-on-primary)"
                fillOpacity="0.9"
            />
            <path
                d="M4.5 18.5c1.5-3.2 4.2-4.7 7.5-4.7s6 1.5 7.5 4.7"
                fill="var(--color-on-primary)"
                fillOpacity="0.9"
            />
        </svg>
    );
}

export default function ChatIllustration() {
    const { t } = useTranslation("common");
    return (
        <div
            className="relative w-full max-w-md mx-auto select-none"
            aria-hidden="true"
        >
            <div className="relative rounded-3xl border border-outline-variant/60 bg-surface-container-low/70 backdrop-blur-sm shadow-2xl overflow-hidden">
                <div className="flex items-center gap-1.5 px-4 py-3 border-b border-outline-variant/60">
                    <span className="w-2.5 h-2.5 rounded-full bg-error-surface" />
                    <span className="w-2.5 h-2.5 rounded-full bg-warning-surface" />
                    <span className="w-2.5 h-2.5 rounded-full bg-primary-soft" />
                    <div className="ml-3 flex items-center gap-2">
                        <Avatar className="w-5 h-5" />
                        <span className="text-xs text-on-surface-variant font-medium">
                            {t("mockup.teamShort")}
                        </span>
                        <span className="text-xs text-primary flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                            {t("mockup.online")}
                        </span>
                    </div>
                </div>

                <div className="px-4 py-6 space-y-4">
                    <div className="animate-float">
                        <div className="flex items-end gap-2">
                            <Avatar className="w-7 h-7 shrink-0" />
                            <ChatBubble />
                        </div>
                    </div>

                    <div className="animate-float animation-delay-200 flex justify-end">
                        <ChatBubble
                            align="right"
                            lines={[{ width: "60%", offset: 0 }]}
                        />
                    </div>

                    <div className="animate-float animation-delay-400">
                        <div className="flex items-end gap-2">
                            <Avatar
                                className="w-7 h-7 shrink-0"
                                tone="accent"
                            />
                            <ChatBubble
                                tone="subtle"
                                lines={[
                                    { width: "85%", offset: 0 },
                                    { width: "65%", offset: 10 },
                                ]}
                            />
                        </div>
                    </div>

                    <div className="flex items-end gap-2">
                        <Avatar className="w-7 h-7 shrink-0" />
                        <div className="flex items-center gap-1.5 rounded-xl px-4 py-3 bg-surface-container-high border border-outline-variant">
                            <span
                                className="w-1.5 h-1.5 rounded-full bg-outline animate-bounce"
                                style={{ animationDelay: "0ms" }}
                            />
                            <span
                                className="w-1.5 h-1.5 rounded-full bg-outline animate-bounce"
                                style={{ animationDelay: "120ms" }}
                            />
                            <span
                                className="w-1.5 h-1.5 rounded-full bg-outline animate-bounce"
                                style={{ animationDelay: "240ms" }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="absolute -bottom-3 -right-3 w-24 h-24 bg-primary-soft rounded-full blur-2xl animate-glowPulse" />
            <div
                className="absolute -top-4 -left-4 w-32 h-32 bg-primary-soft rounded-full blur-3xl animate-glowPulse"
                style={{ animationDelay: "1.5s" }}
            />
        </div>
    );
}
