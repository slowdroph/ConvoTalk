import type { ActivityCountStatus } from "./types";

export type ActivityBadgeKind = "none" | "exact" | "lower-bound";

export interface ActivityBadgeState {
    unreadCount: number | null;
    unreadCountComplete: boolean;
    countStatus: ActivityCountStatus;
}

export interface ActivityBadgeModel {
    kind: ActivityBadgeKind;
    showNumber: boolean;
    showDot: boolean;
    displayText: string | null;
    count: number | null;
    complete: boolean;
    stale: boolean;
    accessibleLabel: string | null;
}

function itemNoun(count: number): string {
    return count === 1 ? "item" : "items";
}

export function getActivityBadge(state: ActivityBadgeState): ActivityBadgeModel {
    const stale =
        state.countStatus === "stale" || state.countStatus === "reconciling";
    const count = state.unreadCount;

    if (count === null || !Number.isFinite(count) || count <= 0) {
        return {
            kind: "none",
            showNumber: false,
            showDot: false,
            displayText: null,
            count,
            complete: state.unreadCountComplete,
            stale,
            accessibleLabel: null,
        };
    }

    if (state.unreadCountComplete) {
        return {
            kind: "exact",
            showNumber: true,
            showDot: false,
            displayText: String(count),
            count,
            complete: true,
            stale,
            accessibleLabel: `${count} unread activity ${itemNoun(count)}`,
        };
    }

    return {
        kind: "lower-bound",
        showNumber: true,
        showDot: false,
        displayText: `${count}+`,
        count,
        complete: false,
        stale,
        accessibleLabel: `at least ${count} unread activity ${itemNoun(count)}`,
    };
}
