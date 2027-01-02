import type { ActivityItemPayload } from "../../types";

export interface ActivityReadMarkers {
    ids: Map<string, string>;
    throughMs: number | null;
    throughIso: string | null;
}

export interface ActivityReadStateInput {
    ids?: string[];
    through?: string;
}

export function createReadMarkers(): ActivityReadMarkers {
    return {
        ids: new Map<string, string>(),
        throughMs: null,
        throughIso: null,
    };
}

export function recordReadMarkers(
    markers: ActivityReadMarkers,
    input: ActivityReadStateInput,
    fallbackTimestamp = new Date().toISOString(),
): boolean {
    let changed = false;
    const throughMs =
        typeof input.through === "string"
            ? Date.parse(input.through)
            : Number.NaN;
    const validThroughIso =
        Number.isFinite(throughMs) && typeof input.through === "string"
            ? input.through
            : null;

    if (Array.isArray(input.ids)) {
        for (const id of input.ids) {
            if (typeof id !== "string" || id.length === 0) continue;
            if (!markers.ids.has(id)) {
                markers.ids.set(id, validThroughIso ?? fallbackTimestamp);
                changed = true;
            }
        }
    }

    if (validThroughIso !== null) {
        if (markers.throughMs === null || throughMs > markers.throughMs) {
            markers.throughMs = throughMs;
            markers.throughIso = validThroughIso;
            changed = true;
        }
    }

    return changed;
}

export function applyReadMarkersToItem(
    item: ActivityItemPayload,
    markers: ActivityReadMarkers,
): ActivityItemPayload {
    if (item.readAt !== null) return item;

    const idTimestamp = markers.ids.get(item.id);
    if (idTimestamp) {
        return { ...item, readAt: idTimestamp };
    }

    if (markers.throughMs !== null) {
        const createdAtMs = Date.parse(item.createdAt);
        if (Number.isFinite(createdAtMs) && createdAtMs <= markers.throughMs) {
            return {
                ...item,
                readAt: markers.throughIso ?? new Date(0).toISOString(),
            };
        }
    }

    return item;
}

export function applyReadMarkersToList(
    items: ActivityItemPayload[],
    markers: ActivityReadMarkers,
): { items: ActivityItemPayload[]; changed: boolean } {
    let changed = false;
    const next = items.map((item) => {
        const updated = applyReadMarkersToItem(item, markers);
        if (updated !== item) changed = true;
        return updated;
    });
    return { items: changed ? next : items, changed };
}
