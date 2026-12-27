import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Sidebar from "../../components/Sidebar/Sidebar";
import i18n from "../../i18n";

vi.mock("../../components/Sidebar/RoomList", () => ({
    default: () => (
        <div>
            <button type="button">Room A</button>
        </div>
    ),
}));

vi.mock("../../components/Sidebar/UserSearchModal", () => ({
    default: () => null,
}));

vi.mock("../../features/groups/components/CreateGroupDialog", () => ({
    default: () => null,
}));

const originalMatchMedia = Object.getOwnPropertyDescriptor(
    window,
    "matchMedia",
);

function installMatchMedia(isDesktop: boolean) {
    const mql = {
        matches: isDesktop,
        media: "(min-width: 1024px)",
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    };
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: vi.fn(() => mql),
    });
}

const baseProps = {
    rooms: [],
    activeRoom: null,
    onSelectRoom: vi.fn(),
    onConversationCreated: vi.fn(),
    onGroupCreated: vi.fn(),
    onDeleteRoom: vi.fn(),
    unreadCounts: {},
    mentionUnreadCounts: {},
};

beforeEach(() => {
    vi.clearAllMocks();
    installMatchMedia(false);
});

afterEach(() => {
    if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
    } else {
        Reflect.deleteProperty(window, "matchMedia");
    }
});

describe("Sidebar off-canvas drawer", () => {
    it("keeps the closed mobile drawer inert and hidden from assistive tech", () => {
        render(<Sidebar {...baseProps} isOpen={false} onClose={vi.fn()} />);

        const aside = document.querySelector("aside");
        expect(aside).not.toBeNull();
        expect(aside).toHaveAttribute("inert");
        expect(aside).toHaveAttribute("aria-hidden", "true");
        expect(aside).toHaveClass("-translate-x-full", "invisible");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("exposes the mobile drawer as a modal, traps focus, and restores focus on Escape", async () => {
        function Harness() {
            const [open, setOpen] = useState(false);
            return (
                <>
                    <button type="button" onClick={() => setOpen(true)}>
                        Open conversations
                    </button>
                    <Sidebar
                        {...baseProps}
                        isOpen={open}
                        onClose={() => setOpen(false)}
                    />
                </>
            );
        }

        render(<Harness />);
        const trigger = screen.getByRole("button", {
            name: "Open conversations",
        });
        trigger.focus();
        fireEvent.click(trigger);

        const dialog = screen.getByRole("dialog", {
            name: i18n.t("chat:sidebar.aria"),
        });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(trigger).toHaveAttribute("inert");
        const close = within(dialog).getByRole("button", {
            name: i18n.t("chat:sidebar.closeAria"),
        });
        expect(close).toHaveFocus();

        fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
        expect(dialog.contains(document.activeElement)).toBe(true);
        expect(document.activeElement).not.toBe(close);

        trigger.focus();
        expect(dialog.contains(document.activeElement)).toBe(true);

        fireEvent.keyDown(document, { key: "Escape" });
        await waitFor(() =>
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );
        expect(trigger).not.toHaveAttribute("inert");
        expect(trigger).toHaveFocus();
    });

    it("renders as a static visible sidebar on desktop without dialog semantics", () => {
        installMatchMedia(true);
        render(<Sidebar {...baseProps} isOpen={false} onClose={vi.fn()} />);

        const aside = screen.getByRole("complementary", {
            name: i18n.t("chat:sidebar.aria"),
        });
        expect(aside).not.toHaveAttribute("inert");
        expect(aside).not.toHaveAttribute("aria-hidden");
        expect(aside).not.toHaveAttribute("role");
        expect(aside.parentElement).toHaveClass("contents");
        expect(
            screen.queryByRole("button", {
                name: i18n.t("chat:sidebar.closeAria"),
            }),
        ).not.toBeInTheDocument();
    });
});
