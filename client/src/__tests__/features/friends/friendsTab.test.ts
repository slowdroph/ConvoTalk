import { describe, expect, it } from "vitest";
import {
    friendsTabHref,
    parseFriendsTab,
} from "../../../features/friends/friendsTab";

describe("friendsTab", () => {
    it("usa amigos como padrão quando não há tab", () => {
        expect(parseFriendsTab(null)).toEqual({
            tab: "friends",
            canonicalize: false,
        });
    });

    it("aceita incoming e outgoing sem canonicalizar", () => {
        expect(parseFriendsTab("incoming")).toEqual({
            tab: "incoming",
            canonicalize: false,
        });
        expect(parseFriendsTab("outgoing")).toEqual({
            tab: "outgoing",
            canonicalize: false,
        });
    });

    it("canonicaliza tab=friends e valores inválidos", () => {
        expect(parseFriendsTab("friends")).toEqual({
            tab: "friends",
            canonicalize: true,
        });
        expect(parseFriendsTab("other")).toEqual({
            tab: "friends",
            canonicalize: true,
        });
    });

    it("gera hrefs canônicos", () => {
        expect(friendsTabHref("friends")).toBe("/friends");
        expect(friendsTabHref("incoming")).toBe("/friends?tab=incoming");
        expect(friendsTabHref("outgoing")).toBe("/friends?tab=outgoing");
    });
});
