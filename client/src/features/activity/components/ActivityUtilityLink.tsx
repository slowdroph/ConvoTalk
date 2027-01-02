import type { ReactNode } from "react";
import { Link, useInRouterContext, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Icon from "../../../components/ui/Icon";
import { focusRingClasses } from "../../../components/ui/buttonStyles";
import {
    ACTIVITY_ITEM,
    isActivityRoute,
} from "../../../components/Navigation/navigation";
import ActivityBadge from "./ActivityBadge";
import { useLocalizedActivityBadge } from "../useLocalizedActivityBadge";

type ActivityUtilityLinkVariant = "rail" | "icon" | "row";

interface ActivityUtilityLinkProps {
    variant: ActivityUtilityLinkVariant;
    className?: string;
}

interface ActivityAnchorProps {
    to?: string;
    href?: string;
    title: string;
    ariaLabel: string;
    ariaCurrent?: "page";
    className: string;
    children: ReactNode;
}

function ActivityAnchor({
    to,
    href,
    title,
    ariaLabel,
    ariaCurrent,
    className,
    children,
}: ActivityAnchorProps) {
    if (to) {
        return (
            <Link
                to={to}
                title={title}
                aria-label={ariaLabel}
                aria-current={ariaCurrent}
                className={className}
            >
                {children}
            </Link>
        );
    }
    return (
        <a
            href={href ?? ACTIVITY_ITEM.to}
            title={title}
            aria-label={ariaLabel}
            aria-current={ariaCurrent}
            className={className}
        >
            {children}
        </a>
    );
}

function ActivityLink({
    variant,
    className,
    active,
    to,
}: ActivityUtilityLinkProps & { active: boolean; to?: string }) {
    const { t: tCommon } = useTranslation("common");
    const { ariaLabel } = useLocalizedActivityBadge();
    const title = tCommon("nav.activity");
    const ariaCurrent = active ? ("page" as const) : undefined;

    if (variant === "rail") {
        const railClass = `relative flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-center transition-colors ${focusRingClasses} ${
            active
                ? "bg-primary-soft text-primary"
                : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
        } ${className}`.trim();

        return (
            <ActivityAnchor
                to={to}
                title={title}
                ariaLabel={ariaLabel}
                ariaCurrent={ariaCurrent}
                className={railClass}
            >
                <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1/2 h-6 w-0.5 -translate-y-1/2 rounded-full bg-primary transition-opacity duration-200 ${
                        active ? "opacity-100" : "opacity-0"
                    }`}
                />
                <span className="relative inline-flex h-5 w-5 items-center justify-center">
                    <Icon
                        name="notifications"
                        filled={active}
                        className="text-xl"
                    />
                    <ActivityBadge className="absolute -right-2.5 -top-1.5 min-w-4 px-1" />
                </span>
                <span className="block whitespace-nowrap text-xs font-medium leading-4">
                    {tCommon("nav.activityShort")}
                </span>
            </ActivityAnchor>
        );
    }

    if (variant === "row") {
        const rowClass = `inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${focusRingClasses} ${
            active
                ? "border-primary-border bg-primary-soft text-primary"
                : "border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container-high"
        } ${className}`.trim();

        return (
            <ActivityAnchor
                to={to}
                title={title}
                ariaLabel={ariaLabel}
                ariaCurrent={ariaCurrent}
                className={rowClass}
            >
                <Icon
                    name="notifications"
                    filled={active}
                    className="text-base"
                />
                <span className="truncate">{tCommon("nav.activity")}</span>
                <ActivityBadge className="min-w-4 px-1" />
            </ActivityAnchor>
        );
    }

    const iconClass = `relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${focusRingClasses} ${
        active
            ? "bg-primary-soft text-primary"
            : "text-on-surface-variant hover:bg-primary-soft hover:text-primary"
    } ${className}`.trim();

    return (
        <ActivityAnchor
            to={to}
            title={title}
            ariaLabel={ariaLabel}
            ariaCurrent={ariaCurrent}
            className={iconClass}
        >
            <Icon name="notifications" filled={active} className="text-xl" />
            <ActivityBadge className="absolute -right-1 -top-1 min-w-4 px-1" />
        </ActivityAnchor>
    );
}

function RoutedActivityLink({
    variant,
    className = "",
}: ActivityUtilityLinkProps) {
    const { pathname } = useLocation();
    return (
        <ActivityLink
            variant={variant}
            className={className}
            active={isActivityRoute(pathname)}
            to={ACTIVITY_ITEM.to}
        />
    );
}

export default function ActivityUtilityLink({
    variant,
    className = "",
}: ActivityUtilityLinkProps) {
    const inRouter = useInRouterContext();
    if (inRouter) {
        return <RoutedActivityLink variant={variant} className={className} />;
    }
    const pathname =
        typeof window !== "undefined" ? window.location.pathname : "/";
    return (
        <ActivityLink
            variant={variant}
            className={className}
            active={isActivityRoute(pathname)}
        />
    );
}
