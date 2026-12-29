import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import AppBottomNav from "../../components/Navigation/AppBottomNav";

const state = vi.hoisted(() => ({ unread: 0, hidden: false }));

vi.mock("../../hooks/useRooms", () => ({
    useRooms: () => ({ totalUnread: state.unread }),
}));

vi.mock("../../hooks/useBottomNav", () => ({
    useBottomNav: () => ({ hidden: state.hidden }),
}));

function renderNav(path = "/chat") {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <AppBottomNav />
        </MemoryRouter>,
    );
}

describe("AppBottomNav", () => {
    beforeEach(() => {
        state.unread = 0;
        state.hidden = false;
    });

    it("renders exactly five primary links in order and no Settings", async () => {
        await act(async () => {
            await i18n.changeLanguage("en");
        });
        renderNav();
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        const links = within(nav).getAllByRole("link");
        expect(links).toHaveLength(5);
        expect(links.map((link) => link.textContent)).toEqual([
            "Chat",
            "Feed",
            "Discover",
            "Friends",
            "Profile",
        ]);
        expect(
            within(nav).queryByRole("link", { name: /Settings/i }),
        ).not.toBeInTheDocument();
        expect(nav).toHaveClass("grid-cols-5");
        for (const link of links) {
            expect(link).toHaveClass("h-16");
            const label = link.querySelector("span.whitespace-nowrap");
            expect(label).not.toBeNull();
            expect(label).toHaveClass("text-xs", "leading-4");
        }
    });

    it("marks only the active destination with aria-current and an indicator", async () => {
        await act(async () => {
            await i18n.changeLanguage("en");
        });
        renderNav("/profile/edit");
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        const current = within(nav).getAllByRole("link", {
            current: "page",
        });
        expect(current).toHaveLength(1);
        expect(current[0]).toHaveAccessibleName("Profile");
        expect(current[0]).toHaveClass("text-primary");
        expect(
            current[0].querySelector('[aria-hidden="true"].bg-primary'),
        ).not.toBeNull();
    });

    it("keeps no primary item active on Settings routes", async () => {
        await act(async () => {
            await i18n.changeLanguage("en");
        });
        renderNav("/settings/account");
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        expect(
            within(nav).queryByRole("link", { current: "page" }),
        ).not.toBeInTheDocument();
    });

    it("announces the unread count on Chat and caps the visual count", async () => {
        await act(async () => {
            await i18n.changeLanguage("en");
        });
        state.unread = 120;
        renderNav();
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        const chat = within(nav).getByRole("link", {
            name: "Chat 120 unread conversations",
        });
        expect(chat).toHaveTextContent("99+");
        const hidden = chat.querySelectorAll(".sr-only");
        expect(hidden[0]).toHaveTextContent("120 unread conversations");
    });

    it("uses the singular unread suffix and omits badges at zero", async () => {
        await act(async () => {
            await i18n.changeLanguage("en");
        });
        state.unread = 1;
        const { unmount } = renderNav();
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        expect(
            within(nav).getByRole("link", {
                name: "Chat 1 unread conversation",
            }),
        ).toBeInTheDocument();
        unmount();

        state.unread = 0;
        renderNav();
        const navZero = screen.getByRole("navigation", {
            name: "Main navigation",
        });
        const chat = within(navZero).getByRole("link", { name: "Chat" });
        expect(chat.querySelector(".sr-only")).toBeNull();
        expect(chat).not.toHaveTextContent("99+");
    });

    it("uses the short French Feed label while keeping full labels in titles", async () => {
        await act(async () => {
            await i18n.changeLanguage("fr");
        });
        renderNav();
        const nav = screen.getByRole("navigation", {
            name: "Navigation principale",
        });
        const links = within(nav).getAllByRole("link");
        expect(links.map((link) => link.textContent)).toEqual([
            "Chat",
            "Fil",
            "Découvrir",
            "Amis",
            "Profil",
        ]);
    });

    it("translates the unread suffix into the active locale", async () => {
        await act(async () => {
            await i18n.changeLanguage("fr");
        });
        state.unread = 2;
        renderNav();
        expect(
            screen.getByRole("link", { name: "Chat 2 conversations non lues" }),
        ).toBeInTheDocument();
    });
});
