import { render, renderHook } from "@testing-library/react";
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

    it("does not let unmount cleanup overwrite the next route title", () => {
        function TitlePage({ title }: { title: string }) {
            usePageTitle(title);
            return null;
        }

        const { rerender } = render(
            <TitlePage key="not-found" title="Page not found" />,
        );
        expect(document.title).toBe("Page not found | ConvoTalk");

        rerender(<TitlePage key="friends" title="Friends" />);
        expect(document.title).toBe("Friends | ConvoTalk");

        rerender(<TitlePage key="overview" title="Settings" />);
        expect(document.title).toBe("Settings | ConvoTalk");
    });

    it("keeps the unread prefix while the route title changes", () => {
        function TitlePage({ title }: { title: string }) {
            usePageTitle(title);
            return null;
        }

        setNotificationBadge(2, true);
        const { rerender, unmount } = render(<TitlePage title="Feed" />);
        expect(document.title).toBe("(2) Feed | ConvoTalk");

        rerender(<TitlePage title="Discover people" />);
        expect(document.title).toBe("(2) Discover people | ConvoTalk");

        unmount();
        expect(document.title).toBe("(2) ConvoTalk");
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
