import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usePageTitle } from "../../hooks/usePageTitle";
import {
    setNotificationBadge,
    setPageTitle,
} from "../../lib/pageTitle";

beforeEach(() => {
    setPageTitle(null);
    setNotificationBadge(0);
    document.title = "ConvoTalk";
});

afterEach(() => {
    setPageTitle(null);
    setNotificationBadge(0);
});

describe("usePageTitle", () => {
    it("define o título da rota e restaura o padrão ao desmontar", () => {
        const { unmount } = renderHook(() => usePageTitle("Feed"));

        expect(document.title).toBe("Feed | ConvoTalk");

        unmount();
        expect(document.title).toBe("ConvoTalk");
    });

    it("combina o badge de notificações com o título atual da rota", () => {
        const { rerender } = renderHook(
            ({ title }: { title: string }) => usePageTitle(title),
            { initialProps: { title: "Feed" } },
        );

        setNotificationBadge(2, true);
        expect(document.title).toBe("(2) Feed | ConvoTalk");

        rerender({ title: "Friends" });
        expect(document.title).toBe("(2) Friends | ConvoTalk");

        setNotificationBadge(0, true);
        expect(document.title).toBe("Friends | ConvoTalk");

        setNotificationBadge(3, false);
        expect(document.title).toBe("Friends | ConvoTalk");
    });
});
