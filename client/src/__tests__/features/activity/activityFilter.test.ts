import { describe, expect, it } from "vitest";
import {
    activityFilterHref,
    activityItemHref,
    activityTargetHref,
    matchesActivityFilter,
    parseActivityFilter,
    sortActivityItems,
} from "../../../features/activity/activityFilter";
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

describe("activity filter helpers", () => {
    it("accepts only the canonical unread filter and flags invalid values for normalization", () => {
        expect(parseActivityFilter("unread")).toEqual({
            filter: "unread",
            canonicalize: false,
        });
        expect(parseActivityFilter(null)).toEqual({
            filter: "all",
            canonicalize: false,
        });
        expect(parseActivityFilter("all")).toEqual({
            filter: "all",
            canonicalize: true,
        });
        expect(parseActivityFilter("")).toEqual({
            filter: "all",
            canonicalize: true,
        });
        expect(parseActivityFilter("bogus")).toEqual({
            filter: "all",
            canonicalize: true,
        });
        expect(activityFilterHref("unread")).toBe("/activity?filter=unread");
        expect(activityFilterHref("all")).toBe("/activity");
    });

    it("resolves every activity target to its push navigation URL", () => {
        expect(
            activityTargetHref({
                kind: "message",
                roomId: "room-1",
                messageId: "msg/with space",
            }),
        ).toBe("/chat/room-1?message=msg%2Fwith%20space");
        expect(
            activityTargetHref({ kind: "friends", tab: "incoming" }),
        ).toBe("/friends?tab=incoming");
        expect(activityTargetHref({ kind: "friends", tab: null })).toBe(
            "/friends",
        );
        expect(activityTargetHref({ kind: "room", roomId: "room-2" })).toBe(
            "/chat/room-2",
        );

        const item = makeItem("a1", "2026-01-02T10:00:00.000Z");
        expect(activityItemHref(item)).toBe("/chat/room-1");
    });

    it("matches unread only for items without readAt", () => {
        const unread = makeItem("a", "2026-01-02T10:00:00.000Z");
        const read = makeItem(
            "b",
            "2026-01-02T10:01:00.000Z",
            "2026-01-02T10:02:00.000Z",
        );
        expect(matchesActivityFilter(unread, "all")).toBe(true);
        expect(matchesActivityFilter(read, "all")).toBe(true);
        expect(matchesActivityFilter(unread, "unread")).toBe(true);
        expect(matchesActivityFilter(read, "unread")).toBe(false);
    });

    it("sorts newest first deterministically without mutating input", () => {
        const items = [
            makeItem("old", "2026-01-02T10:00:00.000Z"),
            makeItem("new-b", "2026-01-02T10:02:00.000Z"),
            makeItem("new-a", "2026-01-02T10:02:00.000Z"),
            makeItem("mid", "2026-01-02T10:01:00.000Z"),
        ];
        const sorted = sortActivityItems(items);
        expect(sorted.map((item) => item.id)).toEqual([
            "new-b",
            "new-a",
            "mid",
            "old",
        ]);
        expect(items.map((item) => item.id)).toEqual([
            "old",
            "new-b",
            "new-a",
            "mid",
        ]);
    });
});
