import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../hooks/useTheme";
import { focusRingClasses } from "../ui/buttonStyles";

export default function ThemeToggle() {
    const { t } = useTranslation("settings");
    const { theme, toggleTheme } = useTheme();
    const isDark = theme === "dark";
    const labelId = useId();
    const descriptionId = useId();

    return (
        <div className="space-y-6">
            <div className="border-b border-outline-variant pb-4">
                <h2 className="text-base font-semibold text-on-surface">
                    {t("theme.title")}
                </h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                    {t("theme.description")}
                </p>
            </div>

            <div className="space-y-5">
                <div className="flex items-center justify-between">
                    <div>
                        <h3
                            id={labelId}
                            className="text-sm font-medium text-on-surface"
                        >
                            {t("theme.darkMode")}
                        </h3>
                        <p
                            id={descriptionId}
                            className="mt-0.5 text-xs text-on-surface-variant"
                        >
                            {isDark
                                ? t("theme.darkHint")
                                : t("theme.lightHint")}
                        </p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-checked={isDark}
                        aria-labelledby={labelId}
                        aria-describedby={descriptionId}
                        onClick={toggleTheme}
                        className={`inline-flex h-11 w-11 flex-shrink-0 cursor-pointer items-center justify-center ${focusRingClasses}`}
                    >
                        <span
                            aria-hidden="true"
                            className={`relative inline-flex h-6 w-11 items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                isDark ? "bg-primary" : "bg-outline-variant"
                            }`}
                        >
                            <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                    isDark ? "translate-x-5" : "translate-x-0"
                                }`}
                            />
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
}
