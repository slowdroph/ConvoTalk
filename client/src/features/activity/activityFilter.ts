import type { ActivityFilter } from "../../services/activity";
import type { ActivityItemPayload, ActivityTargetPayload } from "../../types";

export type { ActivityFilter };

export interface ParsedActivityFilter {
    filter: ActivityFilter;
    canonicalize: boolean;
}

export function parseActivityFilter(raw: string | null): ParsedActivityFilter {
    if (raw === "unread") return { filter: "unread", canonicalize: false };
    return { filter: "all", canonicalize: raw !== null };
}

export function activityFilterHref(filter: ActivityFilter): string {
    return filter === "unread" ? "/activity?filter=unread" : "/activity";
}

export function activityTargetHref(target: ActivityTargetPayload): string {
    switch (target.kind) {
        case "message":
            return `/chat/${target.roomId}?message=${encodeURIComponent(target.messageId)}`;
        case "friends":
            return target.tab === "incoming"
                ? "/friends?tab=incoming"
                : "/friends";
        case "room":
            return `/chat/${target.roomId}`;
    }
}

export function activityItemHref(item: ActivityItemPayload): string {
    return activityTargetHref(item.target);
}

export function matchesActivityFilter(
    item: ActivityItemPayload,
    filter: ActivityFilter,
): boolean {
    return filter === "all" || item.readAt === null;
}

export function sortActivityItems(
    items: ActivityItemPayload[],
): ActivityItemPayload[] {
    const decorated = items.map((item, index) => ({
        item,
        index,
        time: Date.parse(item.createdAt),
    }));

    decorated.sort((a, b) => {
        const aValid = Number.isFinite(a.time);
        const bValid = Number.isFinite(b.time);
        if (aValid && bValid && a.time !== b.time) return b.time - a.time;
        if (aValid !== bValid) return aValid ? -1 : 1;
        if (
            !aValid &&
            !bValid &&
            a.item.createdAt !== b.item.createdAt
        ) {
            return a.item.createdAt < b.item.createdAt ? 1 : -1;
        }
        if (a.item.id !== b.item.id) {
            return a.item.id < b.item.id ? 1 : -1;
        }
        return a.index - b.index;
    });

    return decorated.map((entry) => entry.item);
}
