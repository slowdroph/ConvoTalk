import { useTranslation } from "react-i18next";
import { primaryActionClasses } from "./buttonStyles";

export default function ChatMockup() {
    const { t } = useTranslation("common");

    return (
        <div
            aria-hidden="true"
            className="relative w-full max-w-lg select-none overflow-hidden rounded-2xl border border-outline-variant bg-surface-container/90 shadow-2xl shadow-black/20 backdrop-blur-xl transition duration-300 hover:border-primary/40 lg:max-w-xl dark:shadow-black/60"
        >
            <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-3">
                <div className="flex items-center gap-2">
                    <span className="inline-block h-3 w-3 rounded-full bg-rose-500/80" />
                    <span className="inline-block h-3 w-3 rounded-full bg-amber-500/80" />
                    <span className="inline-block h-3 w-3 rounded-full bg-primary/80" />
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    <span>{t("mockup.team")}</span>
                    <span className="text-on-surface-variant">•</span>
                    <span className="font-semibold text-primary">
                        {t("mockup.online")}
                    </span>
                </div>
            </div>

            <div className="space-y-4 p-5 text-xs sm:text-sm">
                <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-linear-to-tr from-primary to-primary-hover text-xs font-bold text-on-primary ring-2 ring-primary/30">
                        CQ
                    </div>
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-on-surface">
                                Caique Santos
                            </span>
                            <span className="text-[10px] text-on-surface-variant">
                                14:32
                            </span>
                        </div>
                        <div className="max-w-sm rounded-2xl rounded-tl-sm border border-outline-variant bg-surface-container-high px-3.5 py-2.5 text-on-surface shadow-sm">
                            {t("mockup.message1")}
                        </div>
                    </div>
                </div>

                <div className="flex items-end justify-end gap-2 pt-1">
                    <div className="flex flex-col items-end space-y-1">
                        <div
                            className={`max-w-xs rounded-2xl rounded-br-sm px-4 py-2.5 text-left font-medium shadow-lg shadow-primary/20 transition-colors ${primaryActionClasses}`}
                        >
                            {t("mockup.message2")}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-on-surface-variant">
                            <span>14:33</span>
                            <svg
                                className="h-3 w-3 text-primary"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                viewBox="0 0 24 24"
                            >
                                <polyline points="20 6 9 17 4 12" />
                            </svg>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                    <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high">
                        <svg
                            className="h-3.5 w-3.5 text-primary"
                            fill="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                        </svg>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:0.2s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:0.4s]" />
                    </div>
                    <span className="text-[11px] italic text-on-surface-variant">
                        {t("mockup.typing")}
                    </span>
                </div>
            </div>

            <div className="flex items-center justify-between border-t border-outline-variant bg-surface-container-low px-4 py-2.5 text-[11px] text-on-surface-variant">
                <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    {t("mockup.connection")}
                </span>
                <span>Socket.IO &amp; WebRTC</span>
            </div>
        </div>
    );
}
