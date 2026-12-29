import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { focusRingClasses } from "../../components/ui/buttonStyles";
import {
    SETTINGS_CATEGORIES,
    getSettingsSectionsByCategory,
} from "./config";
import SettingsIcon from "./SettingsIcon";

export default function SettingsOverviewPage() {
    const { t } = useTranslation("settings");

    return (
        <div className="mx-auto w-full max-w-3xl min-w-0">
            <header className="border-b border-outline-variant pb-5">
                <h1 className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
                    {t("title")}
                </h1>
                <p className="mt-1 text-xs text-on-surface-variant sm:text-sm">
                    {t("subtitle")}
                </p>
            </header>

            <nav aria-label={t("nav.overview")} className="mt-6 space-y-6">
                {SETTINGS_CATEGORIES.map((category) => {
                    const sections = getSettingsSectionsByCategory(category.id);
                    const headingId = `settings-group-${category.id}`;

                    return (
                        <section
                            key={category.id}
                            aria-labelledby={headingId}
                        >
                            <h2
                                id={headingId}
                                className="px-1 text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                            >
                                {t(category.labelKey)}
                            </h2>
                            <ul className="mt-2 space-y-2">
                                {sections.map((section) => (
                                    <li key={section.id}>
                                        <Link
                                            to={`/settings/${section.id}`}
                                            className={`group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container px-4 py-3 transition-colors hover:border-primary-border hover:bg-surface-container-high ${focusRingClasses}`}
                                        >
                                            <span className="flex min-w-0 items-start gap-3">
                                                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant group-hover:text-primary">
                                                    <SettingsIcon
                                                        id={section.id}
                                                        className="h-4 w-4"
                                                    />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-semibold text-on-surface">
                                                        {t(section.titleKey)}
                                                    </span>
                                                    <span className="mt-0.5 block text-xs leading-relaxed text-on-surface-variant">
                                                        {t(
                                                            section.descriptionKey,
                                                        )}
                                                    </span>
                                                </span>
                                            </span>
                                            <svg
                                                xmlns="http://www.w3.org/2000/svg"
                                                className="h-4 w-4 shrink-0 text-on-surface-variant"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                                aria-hidden="true"
                                                focusable="false"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth="2"
                                                    d="M9 5l7 7-7 7"
                                                />
                                            </svg>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </nav>
        </div>
    );
}
