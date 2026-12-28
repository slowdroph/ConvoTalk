import { useTranslation } from "react-i18next";
import type { AiReplySuggestion } from "@shared/types";
import { focusRingClasses } from "../../../components/ui/buttonStyles";

interface ReplySuggestionsProps {
    suggestions: AiReplySuggestion[];
    onUse: (text: string) => void;
}

export default function ReplySuggestions({
    suggestions,
    onUse,
}: ReplySuggestionsProps) {
    const { t } = useTranslation("chat");

    return (
        <div className="space-y-2">
            {suggestions.map((suggestion, index) => (
                <button
                    key={`${index}-${suggestion.text.slice(0, 12)}`}
                    type="button"
                    onClick={() => onUse(suggestion.text)}
                    className={`w-full rounded-xl border border-outline-variant bg-surface-container-low/60 p-3 text-left transition-colors hover:border-primary-border hover:bg-primary-soft ${focusRingClasses}`}
                    title={t("ai.useSuggestion")}
                >
                    <span className="text-xs uppercase tracking-wide text-primary">
                        {t(`ai.tones.${suggestion.tone}`)}
                    </span>
                    <p className="mt-1 text-sm text-on-surface">
                        {suggestion.text}
                    </p>
                </button>
            ))}
        </div>
    );
}
