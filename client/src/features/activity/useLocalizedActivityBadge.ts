import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { ActivityContext } from "../../contexts/ActivityContext";
import { getActivityBadge } from "./helpers";

const EMPTY_BADGE_STATE = {
    unreadCount: null,
    unreadCountComplete: false,
    countStatus: "loading" as const,
};

export function useLocalizedActivityBadge() {
    const activity = useContext(ActivityContext);
    const { t } = useTranslation("activity");

    const model = getActivityBadge(
        activity
            ? {
                  unreadCount: activity.unreadCount,
                  unreadCountComplete: activity.unreadCountComplete,
                  countStatus: activity.countStatus,
              }
            : EMPTY_BADGE_STATE,
    );

    let badgeLabel: string | null = null;
    if (model.showNumber && model.count !== null) {
        badgeLabel = t(
            model.kind === "exact" ? "badge.unread" : "badge.lowerBound",
            { count: model.count },
        );
        if (model.stale) {
            badgeLabel = `${badgeLabel}${t("badge.staleSuffix")}`;
        }
    }

    const ariaLabel = badgeLabel
        ? t("badge.linkWithBadge", { badge: badgeLabel })
        : t("badge.linkAria");

    return { model, badgeLabel, ariaLabel };
}
