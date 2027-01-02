import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../hooks/useAuth";
import { useRooms } from "../../hooks/useRooms";
import { focusRingClasses } from "../ui/buttonStyles";
import ActivityUtilityLink from "../../features/activity/components/ActivityUtilityLink";
import {
    NAV_ITEMS,
    SETTINGS_ITEM,
    formatBadgeCount,
    isNavItemActive,
    type NavItem,
} from "./navigation";

function RailLink({ item, badge }: { item: NavItem; badge?: number }) {
    const { pathname } = useLocation();
    const { t } = useTranslation("common");
    const active = isNavItemActive(pathname, item.to);
    const unreadLabel = t("nav.unread", { count: badge });

    return (
        <Link
            to={item.to}
            title={t(item.labelKey)}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${focusRingClasses} ${
                active
                    ? "bg-primary-soft text-primary  "
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface   "
            }`}
        >
            <span
                aria-hidden="true"
                className={`absolute left-0 top-1/2 h-6 w-0.5 -translate-y-1/2 rounded-full bg-primary transition-opacity duration-200  ${
                    active ? "opacity-100" : "opacity-0"
                }`}
            />
            <span className="relative inline-flex h-5 w-5 items-center justify-center">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                    focusable="false"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d={item.icon}
                    />
                </svg>
                {badge ? (
                    <span
                        aria-hidden="true"
                        className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-xs font-semibold leading-4 text-on-primary"
                    >
                        {formatBadgeCount(badge)}
                    </span>
                ) : null}
            </span>
            <span className="block whitespace-nowrap text-xs font-medium leading-4">
                {t(item.shortLabelKey ?? item.labelKey)}
            </span>
            {badge ? (
                <>
                    {" "}
                    <span className="sr-only">{unreadLabel}</span>
                </>
            ) : null}
        </Link>
    );
}

export default function AppRail() {
    const { t } = useTranslation("common");
    const { logout } = useAuth();
    const { totalUnread } = useRooms();

    return (
        <nav
            aria-label={t("nav.main")}
            className="hidden w-[76px] shrink-0 flex-col items-center border-r border-outline-variant bg-surface-container py-3 lg:flex  "
        >
            <Link
                to="/chat"
                title="ConvoTalk"
                aria-label={t("nav.goToChat")}
                className={`mb-3 rounded-xl p-1.5 transition-transform hover:scale-105 ${focusRingClasses}`}
            >
                <img
                    src="/logo-192.webp" width={192} height={163}
                    alt="ConvoTalk"
                    className="h-8 w-8 object-contain"
                />
            </Link>

            <div className="flex w-full flex-1 flex-col items-center gap-1 px-2">
                {NAV_ITEMS.map((item) => (
                    <RailLink
                        key={item.to}
                        item={item}
                        badge={item.badge === "unread" ? totalUnread : undefined}
                    />
                ))}
            </div>

            <div className="flex w-full flex-col items-center gap-1 px-2">
                <ActivityUtilityLink variant="rail" />
                <RailLink item={SETTINGS_ITEM} />
                <button
                    type="button"
                    onClick={() => void logout()}
                    title={t("nav.logoutTitle")}
                    aria-label={t("nav.logoutTitle")}
                    className="flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-on-surface-variant transition-colors hover:bg-error-surface hover:text-error   "
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                        />
                    </svg>
                    <span className="text-xs font-medium leading-none">
                        {t("nav.logout")}
                    </span>
                </button>
            </div>
        </nav>
    );
}
