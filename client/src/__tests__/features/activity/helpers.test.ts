import { describe, expect, it } from "vitest";
import { getActivityBadge } from "../../../features/activity/helpers";

describe("activity badge helper", () => {
    it("exibe contagem exata quando o snapshot é completo", () => {
        const badge = getActivityBadge({
            unreadCount: 3,
            unreadCountComplete: true,
            countStatus: "confirmed",
        });

        expect(badge.kind).toBe("exact");
        expect(badge.showNumber).toBe(true);
        expect(badge.showDot).toBe(false);
        expect(badge.displayText).toBe("3");
        expect(badge.accessibleLabel).toBe("3 unread activity items");
        expect(badge.stale).toBe(false);
    });

    it("exibe limite inferior com sinal de mais quando incompleto e maior que zero", () => {
        const badge = getActivityBadge({
            unreadCount: 500,
            unreadCountComplete: false,
            countStatus: "confirmed",
        });

        expect(badge.kind).toBe("lower-bound");
        expect(badge.showNumber).toBe(true);
        expect(badge.showDot).toBe(false);
        expect(badge.displayText).toBe("500+");
        expect(badge.accessibleLabel).toBe(
            "at least 500 unread activity items",
        );
        expect(badge.complete).toBe(false);
    });

    it("não exibe número nem ponto para zero incompleto", () => {
        const badge = getActivityBadge({
            unreadCount: 0,
            unreadCountComplete: false,
            countStatus: "confirmed",
        });

        expect(badge.kind).toBe("none");
        expect(badge.showNumber).toBe(false);
        expect(badge.showDot).toBe(false);
        expect(badge.displayText).toBeNull();
        expect(badge.accessibleLabel).toBeNull();
        expect(badge.complete).toBe(false);
    });

    it("não exibe número nem ponto para zero completo", () => {
        const badge = getActivityBadge({
            unreadCount: 0,
            unreadCountComplete: true,
            countStatus: "confirmed",
        });

        expect(badge.kind).toBe("none");
        expect(badge.showNumber).toBe(false);
        expect(badge.showDot).toBe(false);
        expect(badge.displayText).toBeNull();
    });

    it("não fabrica contagem em loading ou stale sem snapshot", () => {
        const loading = getActivityBadge({
            unreadCount: null,
            unreadCountComplete: false,
            countStatus: "loading",
        });
        const stale = getActivityBadge({
            unreadCount: null,
            unreadCountComplete: false,
            countStatus: "stale",
        });

        expect(loading.kind).toBe("none");
        expect(loading.showNumber).toBe(false);
        expect(loading.showDot).toBe(false);
        expect(loading.stale).toBe(false);
        expect(stale.kind).toBe("none");
        expect(stale.showNumber).toBe(false);
        expect(stale.showDot).toBe(false);
        expect(stale.stale).toBe(true);
    });

    it("mantém o último snapshot exibido como stale, sem promovê-lo a confirmado", () => {
        const badge = getActivityBadge({
            unreadCount: 4,
            unreadCountComplete: true,
            countStatus: "stale",
        });

        expect(badge.kind).toBe("exact");
        expect(badge.displayText).toBe("4");
        expect(badge.stale).toBe(true);
    });

    it("mantém a contagem exata preservada como stale durante reconciliação", () => {
        const badge = getActivityBadge({
            unreadCount: 3,
            unreadCountComplete: true,
            countStatus: "reconciling",
        });

        expect(badge.kind).toBe("exact");
        expect(badge.showNumber).toBe(true);
        expect(badge.displayText).toBe("3");
        expect(badge.complete).toBe(true);
        expect(badge.stale).toBe(true);
    });

    it("mantém o limite inferior preservado como stale durante reconciliação", () => {
        const badge = getActivityBadge({
            unreadCount: 500,
            unreadCountComplete: false,
            countStatus: "reconciling",
        });

        expect(badge.kind).toBe("lower-bound");
        expect(badge.showNumber).toBe(true);
        expect(badge.displayText).toBe("500+");
        expect(badge.complete).toBe(false);
        expect(badge.stale).toBe(true);
    });

    it("não fabrica contagem nem dot para count null durante reconciliação", () => {
        const badge = getActivityBadge({
            unreadCount: null,
            unreadCountComplete: false,
            countStatus: "reconciling",
        });

        expect(badge.kind).toBe("none");
        expect(badge.showNumber).toBe(false);
        expect(badge.showDot).toBe(false);
        expect(badge.displayText).toBeNull();
        expect(badge.accessibleLabel).toBeNull();
        expect(badge.stale).toBe(true);
    });

    it("restaura a apresentação normal quando a contagem é confirmada", () => {
        const badge = getActivityBadge({
            unreadCount: 3,
            unreadCountComplete: true,
            countStatus: "confirmed",
        });

        expect(badge.kind).toBe("exact");
        expect(badge.displayText).toBe("3");
        expect(badge.stale).toBe(false);
    });

    it("usa singular para uma atividade", () => {
        const exact = getActivityBadge({
            unreadCount: 1,
            unreadCountComplete: true,
            countStatus: "confirmed",
        });
        const lowerBound = getActivityBadge({
            unreadCount: 1,
            unreadCountComplete: false,
            countStatus: "confirmed",
        });

        expect(exact.accessibleLabel).toBe("1 unread activity item");
        expect(lowerBound.accessibleLabel).toBe(
            "at least 1 unread activity item",
        );
    });
});
