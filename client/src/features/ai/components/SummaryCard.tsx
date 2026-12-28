import { useTranslation } from "react-i18next";
import type { AiSummaryPayload } from "@shared/types";

interface SummaryCardProps {
    summary: AiSummaryPayload;
}

export default function SummaryCard({ summary }: SummaryCardProps) {
    const { t } = useTranslation("chat");

    return (
        <div className="rounded-xl border border-outline-variant bg-background/60 p-3">
            <p className="text-sm leading-relaxed text-on-surface  whitespace-pre-wrap">
                {summary.summary}
            </p>
            {summary.keyPoints.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                    {summary.keyPoints.map((point, index) => (
                        <li
                            key={`${index}-${point.slice(0, 12)}`}
                            className="flex gap-2 text-xs text-on-surface-variant "
                        >
                            <span className="text-primary shrink-0">•</span>
                            <span>{point}</span>
                        </li>
                    ))}
                </ul>
            )}
            <p className="mt-3 text-xs text-on-surface-variant ">
                {t("ai.analyzed", { count: summary.messageCount })}
            </p>
        </div>
    );
}
