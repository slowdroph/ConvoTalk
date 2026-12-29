import { describe, expect, it } from "vitest";
import {
    MOBILE_NAV_ITEMS,
    NAV_ITEMS,
    SETTINGS_ITEM,
    formatBadgeCount,
    isNavItemActive,
    isSettingsRoute,
} from "../../components/Navigation/navigation";

describe("navigation", () => {
    it("considera subrotas como parte do destino", () => {
        expect(isNavItemActive("/chat", "/chat")).toBe(true);
        expect(isNavItemActive("/chat/abc", "/chat")).toBe(true);
        expect(isNavItemActive("/profile/ana", "/profile")).toBe(true);
        expect(isNavItemActive("/profile/edit", "/profile")).toBe(true);
        expect(isNavItemActive("/discover/groups", "/discover")).toBe(true);
        expect(isNavItemActive("/profilex", "/profile")).toBe(false);
        expect(isNavItemActive("/feed", "/chat")).toBe(false);
        expect(isNavItemActive("/settings", "/chat")).toBe(false);
        expect(isNavItemActive("/settings/account", "/profile")).toBe(false);
    });

    it("keeps five primary destinations in the approved order", () => {
        expect(NAV_ITEMS.map((item) => item.to)).toEqual([
            "/chat",
            "/feed",
            "/discover",
            "/friends",
            "/profile",
        ]);
        expect(
            NAV_ITEMS.every(
                (item) =>
                    item.shortLabelKey && item.shortLabelKey !== item.labelKey,
            ),
        ).toBe(true);
        expect(NAV_ITEMS[0].badge).toBe("unread");
    });

    it("never renders Settings in the mobile bottom bar", () => {
        expect(MOBILE_NAV_ITEMS).toHaveLength(5);
        expect(MOBILE_NAV_ITEMS.map((item) => item.to)).toEqual(
            NAV_ITEMS.map((item) => item.to),
        );
        expect(MOBILE_NAV_ITEMS).not.toContainEqual(SETTINGS_ITEM);
        expect(MOBILE_NAV_ITEMS.some((item) => item.to === "/settings")).toBe(
            false,
        );
    });

    it("treats Settings as a utility route", () => {
        expect(isSettingsRoute("/settings")).toBe(true);
        expect(isSettingsRoute("/settings/appearance")).toBe(true);
        expect(isSettingsRoute("/settingsx")).toBe(false);
        expect(isSettingsRoute("/profile")).toBe(false);
    });

    it("caps the visible badge count at 99+", () => {
        expect(formatBadgeCount(1)).toBe("1");
        expect(formatBadgeCount(99)).toBe("99");
        expect(formatBadgeCount(100)).toBe("99+");
        expect(formatBadgeCount(250)).toBe("99+");
    });
});
