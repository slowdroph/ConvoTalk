import { Link, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";
import Avatar from "../components/ui/Avatar";
import { focusRingClasses } from "../components/ui/buttonStyles";
import {
    SETTINGS_CATEGORIES,
    getSettingsSection,
    getSettingsSectionsByCategory,
} from "../features/settings/config";
import SettingsIcon from "../features/settings/SettingsIcon";

export default function SettingsPage() {
    const { pathname } = useLocation();
    const { t } = useTranslation(["settings", "common"]);
    const { user } = useAuth();

    const normalizedPath =
        pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    const isOverview = normalizedPath === "/settings";
    const sectionMatch = /^\/settings\/([^/]+)$/.exec(normalizedPath);
    const activeSection = sectionMatch
        ? getSettingsSection(sectionMatch[1])
        : undefined;

    const pageTitle = isOverview
        ? t("title")
        : activeSection
          ? t("documentTitle", {
                section: t(activeSection.titleKey),
                settings: t("title"),
            })
          : t("common:notFound.title");
    usePageTitle(pageTitle);

    const backTo = isOverview ? "/profile" : "/settings";
    const backLabel = isOverview
        ? t("header.backToProfile")
        : t("header.backToSettings");

    return (
        <div className="flex h-full min-h-0 flex-col bg-background text-on-surface antialiased selection:bg-primary selection:text-on-primary">
            <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-outline-variant bg-surface-container/90 px-4 py-2 backdrop-blur-md sm:px-6">
                <Link
                    replace
                    to={backTo}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high/60 hover:text-on-surface ${focusRingClasses}`}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4 shrink-0"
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
                            d="M10 19l-7-7m0 0l7-7m-7 7h18"
                        />
                    </svg>
                    <span className="whitespace-nowrap">{backLabel}</span>
                </Link>

                <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden min-w-0 flex-col text-right sm:flex">
                        <span className="max-w-44 truncate text-xs font-semibold text-on-surface">
                            {user?.name}
                        </span>
                        <span className="max-w-44 truncate font-mono text-xs text-on-surface-variant">
                            {user?.email}
                        </span>
                    </div>
                    <Avatar
                        src={user?.avatar}
                        name={user?.name || "?"}
                        size="sm"
                        className="h-9 w-9 rounded-full shadow ring-2 ring-primary-border"
                    />
                </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
                <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-outline-variant bg-surface-container-high p-4 md:flex lg:w-64">
                    <nav
                        aria-label={t("nav.sections")}
                        className="space-y-6"
                    >
                        {SETTINGS_CATEGORIES.map((category) => (
                            <div key={category.id} className="space-y-1">
                                <p className="px-3 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                                    {t(category.labelKey)}
                                </p>
                                <ul className="space-y-1">
                                    {getSettingsSectionsByCategory(
                                        category.id,
                                    ).map((section) => {
                                        const isActive =
                                            activeSection?.id === section.id;
                                        const isDanger =
                                            section.id === "danger";

                                        return (
                                            <li key={section.id}>
                                                <Link
                                                    to={`/settings/${section.id}`}
                                                    aria-current={
                                                        isActive
                                                            ? "page"
                                                            : undefined
                                                    }
                                                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${focusRingClasses} ${
                                                        isActive
                                                            ? isDanger
                                                                ? "border-danger-border bg-danger-soft text-danger"
                                                                : "border-primary-border bg-primary-soft text-primary"
                                                            : isDanger
                                                              ? "border-transparent text-danger hover:bg-danger-soft"
                                                              : "border-transparent text-on-surface-variant hover:bg-surface-container-high/60 hover:text-on-surface"
                                                    }`}
                                                >
                                                    <span className="flex min-w-0 items-center gap-2.5 text-left">
                                                        <SettingsIcon
                                                            id={section.id}
                                                        />
                                                        <span>
                                                            {t(
                                                                section.titleKey,
                                                            )}
                                                        </span>
                                                    </span>
                                                    {isActive && (
                                                        <span
                                                            aria-hidden="true"
                                                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                                                isDanger
                                                                    ? "bg-danger"
                                                                    : "bg-primary"
                                                            }`}
                                                        />
                                                    )}
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </nav>
                </aside>

                <div className="min-w-0 flex-1 overflow-y-auto bg-background p-4 sm:p-6 lg:p-8">
                    <Outlet />
                </div>
            </div>
        </div>
    );
}
