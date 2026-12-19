import { isInterestId } from "@shared/interests";
import type { DiscoverActivityWindow, GroupSort } from "@shared/types";

export const GROUP_PAGE_SIZE = 12;
export const MAX_GROUP_FILTER_INTERESTS = 5;

const ACTIVITY_WINDOWS: readonly DiscoverActivityWindow[] = [
    "24h",
    "7d",
    "30d",
];

const SORTS: readonly GroupSort[] = ["active", "popular", "new", "name"];

export interface GroupFilterState {
    q: string;
    interests: string[];
    activeWithin: DiscoverActivityWindow | null;
    sort: GroupSort;
}

export function emptyGroupFilters(): GroupFilterState {
    return {
        q: "",
        interests: [],
        activeWithin: null,
        sort: "active",
    };
}

function parseList(raw: string | null): string[] {
    if (!raw) return [];
    const seen = new Set<string>();
    for (const item of raw.split(",")) {
        const value = item.trim();
        if (value && isInterestId(value)) seen.add(value);
        if (seen.size >= MAX_GROUP_FILTER_INTERESTS) break;
    }
    return Array.from(seen);
}

export function parseGroupFilters(params: URLSearchParams): GroupFilterState {
    const activeWithin = params.get("activeWithin");
    const sort = params.get("sort");

    return {
        q: (params.get("q") ?? "").trim().slice(0, 50),
        interests: parseList(params.get("interests")),
        activeWithin: ACTIVITY_WINDOWS.includes(
            activeWithin as DiscoverActivityWindow,
        )
            ? (activeWithin as DiscoverActivityWindow)
            : null,
        sort: SORTS.includes(sort as GroupSort) ? (sort as GroupSort) : "active",
    };
}

export function serializeGroupFilters(
    filters: GroupFilterState,
): URLSearchParams {
    const params = new URLSearchParams();

    if (filters.q.trim()) params.set("q", filters.q.trim());
    if (filters.interests.length) {
        params.set("interests", filters.interests.join(","));
    }
    if (filters.activeWithin) {
        params.set("activeWithin", filters.activeWithin);
    }
    if (filters.sort !== "active") params.set("sort", filters.sort);

    return params;
}

export interface PublicGroupsRequestQuery {
    q?: string;
    interests?: string;
    activeWithin?: DiscoverActivityWindow;
    sort: GroupSort;
    page: number;
    limit: number;
}

export function toPublicGroupsQuery(
    filters: GroupFilterState,
    page: number,
): PublicGroupsRequestQuery {
    const query: PublicGroupsRequestQuery = {
        sort: filters.sort,
        page,
        limit: GROUP_PAGE_SIZE,
    };

    const q = filters.q.trim();
    if (q) query.q = q;
    if (filters.interests.length) {
        query.interests = filters.interests.join(",");
    }
    if (filters.activeWithin) query.activeWithin = filters.activeWithin;

    return query;
}

export function countActiveGroupFilters(filters: GroupFilterState): number {
    return filters.interests.length + (filters.activeWithin ? 1 : 0);
}

export function hasActiveGroupFilters(filters: GroupFilterState): boolean {
    return countActiveGroupFilters(filters) > 0;
}
