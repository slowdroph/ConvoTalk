import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ConversationActionsMenu from "../../../../features/chat/conversation/components/ConversationActionsMenu";
import i18n from "../../../../i18n";
import type { Room } from "../../../../types";

function makeGroupRoom(overrides: Partial<Room> = {}): Room {
    return {
        _id: "group-1",
        name: "Study Group",
        description: "",
        type: "group",
        participants: [],
        admins: [],
        preferences: {
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
        },
        unreadCount: 0,
        mentionUnreadCount: 0,
        revision: 1,
        lastMessageAt: "2026-12-30T10:00:00.000Z",
        lastMessagePreview: "",
        ...overrides,
    };
}

function renderMenu(leaveBlockedReason: string | null) {
    const handlers = {
        onTogglePin: vi.fn(),
        onToggleMute: vi.fn(),
        onMarkUnread: vi.fn(),
        onToggleArchive: vi.fn(),
        onRequestLeave: vi.fn(),
        onRequestDelete: vi.fn(),
    };
    render(
        <ConversationActionsMenu
            room={makeGroupRoom()}
            displayName="Study Group"
            isActive
            leaveBlockedReason={leaveBlockedReason}
            {...handlers}
        />,
    );
    const trigger = screen.getByRole("button", {
        name: i18n.t("chat:sidebar.actions.menuFor", {
            name: "Study Group",
        }),
    });
    const openWithArrowDown = () => {
        trigger.focus();
        fireEvent.keyDown(trigger, { key: "ArrowDown" });
        return screen.getByRole("menu");
    };
    return { handlers, trigger, openWithArrowDown };
}

describe("ConversationActionsMenu disabled Leave accessibility", () => {
    it.each(["soleMemberHint", "creatorPromoteHint"])(
        "keeps disabled Leave focusable, described and inert (%s)",
        async (hintKey) => {
            const user = userEvent.setup();
            const reason = i18n.t(`chat:group.${hintKey}`);
            const { handlers, openWithArrowDown } = renderMenu(reason);
            const menu = openWithArrowDown();

            const pin = within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.pin"),
            });
            expect(pin).toHaveFocus();

            fireEvent.keyDown(pin, { key: "ArrowDown" });
            const mute = within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.mute"),
            });
            expect(mute).toHaveFocus();

            fireEvent.keyDown(mute, { key: "ArrowDown" });
            const archive = within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.archive"),
            });
            expect(archive).toHaveFocus();

            fireEvent.keyDown(archive, { key: "ArrowDown" });
            const leave = within(menu).getByRole("menuitem", {
                name: i18n.t("chat:group.leaveGroup"),
            });
            expect(leave).toHaveFocus();
            expect(leave).not.toHaveAttribute("disabled");
            expect(leave).toHaveAttribute("aria-disabled", "true");
            expect(leave).toHaveAccessibleDescription(reason);
            expect(leave).toHaveClass("opacity-60");

            fireEvent.keyDown(leave, { key: "ArrowUp" });
            expect(archive).toHaveFocus();
            fireEvent.keyDown(archive, { key: "ArrowDown" });
            expect(leave).toHaveFocus();

            await user.keyboard("{Enter}");
            await user.keyboard(" ");
            expect(handlers.onRequestLeave).not.toHaveBeenCalled();

            fireEvent.click(leave);
            expect(handlers.onRequestLeave).not.toHaveBeenCalled();
            expect(screen.getByRole("menu")).toBeInTheDocument();
            expect(leave).toHaveFocus();
        },
    );

    it("keeps enabled Leave keyboard-operable and keeps existing navigation working", async () => {
        const user = userEvent.setup();
        const { handlers, openWithArrowDown } = renderMenu(null);
        const menu = openWithArrowDown();

        fireEvent.keyDown(menu, { key: "End" });
        const leave = within(menu).getByRole("menuitem", {
            name: i18n.t("chat:group.leaveGroup"),
        });
        expect(leave).toHaveFocus();
        expect(leave).not.toHaveAttribute("aria-disabled");
        expect(leave).not.toHaveAttribute("aria-describedby");

        fireEvent.keyDown(leave, { key: "Home" });
        const pin = within(menu).getByRole("menuitem", {
            name: i18n.t("chat:sidebar.actions.pin"),
        });
        expect(pin).toHaveFocus();

        fireEvent.keyDown(pin, { key: "End" });
        expect(leave).toHaveFocus();

        await user.keyboard("{Enter}");
        expect(handlers.onRequestLeave).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
});
