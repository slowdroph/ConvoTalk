import { useTranslation } from "react-i18next";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../../../../components/ui/buttonStyles";

interface InlineEditActionsProps {
    saving: boolean;
    error: string | null;
    onCancel: () => void;
    submitLabel?: string;
}

export default function InlineEditActions({
    saving,
    error,
    onCancel,
    submitLabel,
}: InlineEditActionsProps) {
    const { t } = useTranslation("profile");

    return (
        <div className="mt-3">
            {error && (
                <p
                    role="alert"
                    className="mb-2 rounded-lg border border-error-border bg-error-surface px-3 py-2 text-xs text-error "
                >
                    {error}
                </p>
            )}
            <div className="flex items-center justify-end gap-2">
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={saving}
                    className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:opacity-50    ${focusRingClasses}`}
                >
                    {t("inline.cancel")}
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                >
                    {saving && (
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    )}
                    {submitLabel ?? t("inline.save")}
                </button>
            </div>
        </div>
    );
}
