import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FOCUS_RING } from "../utils";

const TABS = [
    { to: "/discover", labelKey: "tabs.people", end: true },
    { to: "/discover/groups", labelKey: "tabs.groups", end: false },
] as const;

export default function DiscoverTabs() {
    const { t } = useTranslation("discover");

    return (
        <nav aria-label={t("tabs.aria")} className="flex items-center gap-1">
            {TABS.map((tab) => (
                <NavLink
                    key={tab.to}
                    to={tab.to}
                    end={tab.end}
                    className={({ isActive }) =>
                        `inline-flex min-h-10 items-center rounded-xl border px-3.5 text-xs font-medium transition-colors ${FOCUS_RING} ${
                            isActive
                                ? "border-emerald-600/30 bg-emerald-50 text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "border-transparent text-slate-600 hover:bg-slate-100 dark:text-noir-text-muted dark:hover:bg-noir-surface-alt"
                        }`
                    }
                >
                    {t(tab.labelKey)}
                </NavLink>
            ))}
        </nav>
    );
}
