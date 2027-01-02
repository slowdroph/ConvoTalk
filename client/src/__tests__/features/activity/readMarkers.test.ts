import { describe, expect, it } from "vitest";
import {
    applyReadMarkersToList,
    createReadMarkers,
    recordReadMarkers,
} from "../../../features/activity/readMarkers";
import type { ActivityItemPayload } from "../../../types";

function makeItem(
    id: string,
    createdAt: string,
    readAt: string | null = null,
): ActivityItemPayload {
    return {
        id,
        type: "mention",
        createdAt,
        readAt,
        actor: null,
        room: null,
        target: { kind: "room", roomId: "room-1" },
    };
}

describe("activity read markers", () => {
    it("marks ids and items created up to the through cutoff", () => {
        const markers = createReadMarkers();
        recordReadMarkers(markers, {
            ids: ["a"],
            through: "2026-01-02T10:01:00.000Z",
        });

        const result = applyReadMarkersToList(
            [
                makeItem("before", "2026-01-02T10:00:00.000Z"),
                makeItem("cutoff", "2026-01-02T10:01:00.000Z"),
                makeItem("after", "2026-01-02T10:01:00.001Z"),
                makeItem("id-newer", "2026-01-02T10:05:00.000Z"),
                makeItem(
                    "already",
                    "2026-01-02T10:06:00.000Z",
                    "2026-01-02T10:07:00.000Z",
                ),
            ],
            markers,
        );

        expect(result.changed).toBe(true);
        const byId = new Map(result.items.map((item) => [item.id, item]));
        expect(byId.get("before")?.readAt).not.toBeNull();
        expect(byId.get("cutoff")?.readAt).not.toBeNull();
        expect(byId.get("after")?.readAt).toBeNull();
        expect(byId.get("id-newer")?.readAt).toBeNull();
        expect(byId.get("already")?.readAt).toBe("2026-01-02T10:07:00.000Z");

        recordReadMarkers(markers, { ids: ["id-newer"] });
        const second = applyReadMarkersToList(result.items, markers);
        expect(
            second.items.find((item) => item.id === "id-newer")?.readAt,
        ).not.toBeNull();
        expect(second.changed).toBe(true);
    });

    it("keeps markers monotonic across repeated and out-of-order events", () => {
        const markers = createReadMarkers();
        expect(
            recordReadMarkers(markers, {
                through: "2026-01-02T10:05:00.000Z",
            }),
        ).toBe(true);
        expect(
            recordReadMarkers(markers, {
                through: "2026-01-02T10:01:00.000Z",
            }),
        ).toBe(false);
        expect(
            recordReadMarkers(markers, {
                ids: ["a"],
                through: "2026-01-02T10:05:00.000Z",
            }),
        ).toBe(true);
        expect(recordReadMarkers(markers, { ids: ["a"] })).toBe(false);
        expect(markers.throughIso).toBe("2026-01-02T10:05:00.000Z");

        const items = [makeItem("a", "2026-01-02T10:04:00.000Z")];
        const first = applyReadMarkersToList(items, markers);
        const second = applyReadMarkersToList(first.items, markers);
        expect(second.changed).toBe(false);
        expect(second.items[0].readAt).not.toBeNull();
    });

    it("never clears readAt that came from the server", () => {
        const markers = createReadMarkers();
        const item = makeItem(
            "a",
            "2026-01-02T10:00:00.000Z",
            "2026-01-02T10:02:00.000Z",
        );
        expect(
            applyReadMarkersToList([item], markers).items[0].readAt,
        ).toBe("2026-01-02T10:02:00.000Z");
    });
});
