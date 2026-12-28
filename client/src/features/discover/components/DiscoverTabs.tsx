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
                        `inline-flex min-h-11 items-center rounded-xl border px-3.5 text-xs font-medium transition-colors ${FOCUS_RING} ${
                            isActive
                                ? "border-primary-border bg-primary-soft text-primary   "
                                : "border-transparent text-on-surface-variant hover:bg-surface-container-high  "
                        }`
                    }
                >
                    {t(tab.labelKey)}
                </NavLink>
            ))}
        </nav>
    );
}
