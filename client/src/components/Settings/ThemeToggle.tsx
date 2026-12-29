import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../hooks/useTheme";
import type { ThemePreference } from "../../lib/theme";

const THEME_OPTIONS: Array<{
    value: ThemePreference;
    labelKey: string;
    hintKey: string;
}> = [
    {
        value: "system",
        labelKey: "theme.system",
        hintKey: "theme.systemHint",
    },
    {
        value: "light",
        labelKey: "theme.light",
        hintKey: "theme.lightHint",
    },
    {
        value: "dark",
        labelKey: "theme.dark",
        hintKey: "theme.darkHint",
    },
];

export default function ThemeToggle() {
    const { t } = useTranslation("settings");
    const { preference, theme, setPreference, persistenceError } = useTheme();
    const baseId = useId();
    const descriptionId = `${baseId}-effective`;
    const effectiveThemeLabel =
        theme === "dark" ? t("theme.dark") : t("theme.light");
    const effectiveDescription =
        preference === "system"
            ? t("theme.currentSystem", { theme: effectiveThemeLabel })
            : t("theme.current", { theme: effectiveThemeLabel });

    return (
        <div className="space-y-6">
            {persistenceError && (
                <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-surface px-4 py-3 text-xs text-warning"
                >
                    {t("theme.persistenceWarning")}
                </div>
            )}

            <fieldset
                className="min-w-0 border-0 p-0"
                aria-describedby={descriptionId}
            >
                <legend className="mb-2 p-0 text-sm font-semibold text-on-surface">
                    {t("theme.legend")}
                </legend>
                <p
                    id={descriptionId}
                    className="mb-3 text-xs leading-relaxed text-on-surface-variant"
                >
                    {effectiveDescription}
                </p>

                <div className="space-y-2">
                    {THEME_OPTIONS.map((option) => {
                        const id = `${baseId}-${option.value}`;
                        const labelId = `${id}-label`;
                        const hintId = `${id}-hint`;
                        const checked = preference === option.value;

                        return (
                            <label
                                key={option.value}
                                htmlFor={id}
                                className={`relative flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus-ring ${
                                    checked
                                        ? "border-primary-border bg-primary-soft"
                                        : "border-outline-variant bg-surface-container-low hover:bg-surface-container-high"
                                }`}
                            >
                                <input
                                    id={id}
                                    type="radio"
                                    name="theme-preference"
                                    value={option.value}
                                    checked={checked}
                                    onChange={() => setPreference(option.value)}
                                    aria-labelledby={labelId}
                                    aria-describedby={hintId}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                />
                                <span
                                    aria-hidden="true"
                                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                        checked
                                            ? "border-primary bg-primary"
                                            : "border-outline-variant bg-surface-container-lowest"
                                    }`}
                                >
                                    {checked && (
                                        <span className="h-2 w-2 rounded-full bg-on-primary" />
                                    )}
                                </span>
                                <span className="min-w-0">
                                    <span
                                        id={labelId}
                                        className="block text-sm font-medium text-on-surface"
                                    >
                                        {t(option.labelKey)}
                                    </span>
                                    <span
                                        id={hintId}
                                        className="mt-0.5 block text-xs leading-relaxed text-on-surface-variant"
                                    >
                                        {t(option.hintKey)}
                                    </span>
                                </span>
                            </label>
                        );
                    })}
                </div>
            </fieldset>
        </div>
    );
}
