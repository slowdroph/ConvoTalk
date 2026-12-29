import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useRooms } from "../../hooks/useRooms";
import { useBottomNav } from "../../hooks/useBottomNav";
import { focusRingClasses } from "../ui/buttonStyles";
import {
    MOBILE_NAV_ITEMS,
    formatBadgeCount,
    isNavItemActive,
    type NavItem,
} from "./navigation";

const HEIGHT_CLASS = "h-[calc(4rem+env(safe-area-inset-bottom))]";

function BottomLink({ item, badge }: { item: NavItem; badge?: number }) {
    const { pathname } = useLocation();
    const { t } = useTranslation("common");
    const active = isNavItemActive(pathname, item.to);
    const unreadLabel = t("nav.unread", { count: badge });

    return (
        <Link
            to={item.to}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 transition-colors ${focusRingClasses} ${
                active ? "text-primary" : "text-on-surface-variant"
            }`}
        >
            <span
                aria-hidden="true"
                className={`absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-primary transition-opacity duration-200 ${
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

export default function AppBottomNav() {
    const { t } = useTranslation("common");
    const { totalUnread } = useRooms();
    const { hidden } = useBottomNav();

    return (
        <nav
            aria-label={t("nav.main")}
            data-bottom-nav
            inert={hidden}
            className={`fixed inset-x-0 bottom-0 z-40 grid ${HEIGHT_CLASS} grid-cols-5 items-stretch border-t border-outline-variant bg-surface-container/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md transition-transform duration-200 ease-out lg:hidden ${
                hidden
                    ? "pointer-events-none translate-y-full"
                    : "translate-y-0"
            }`}
        >
            {MOBILE_NAV_ITEMS.map((item) => (
                <BottomLink
                    key={item.to}
                    item={item}
                    badge={item.badge === "unread" ? totalUnread : undefined}
                />
            ))}
        </nav>
    );
}
