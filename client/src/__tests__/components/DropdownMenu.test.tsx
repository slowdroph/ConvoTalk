import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import DropdownMenu from "../../components/ui/DropdownMenu";

function setup({
    align = "right",
    onClose = vi.fn(),
    onSelect = vi.fn(),
}: {
    align?: "left" | "right";
    onClose?: () => void;
    onSelect?: () => void;
} = {}) {
    render(
        <DropdownMenu
            align={align}
            onClose={onClose}
            trigger={({ onClick, ...ariaProps }) => (
                <button type="button" onClick={onClick} {...ariaProps}>
                    Open menu
                </button>
            )}
        >
            <button type="button" role="menuitem" onClick={onSelect}>
                First item
            </button>
        </DropdownMenu>,
    );

    return {
        trigger: screen.getByRole("button", { name: "Open menu" }),
        onClose,
        onSelect,
    };
}

describe("DropdownMenu", () => {
    it("renders the panel in a portal outside the trigger tree", () => {
        const { trigger } = setup();

        expect(trigger).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(trigger);

        const menu = screen.getByRole("menu");

        expect(menu.parentElement).toBe(document.body);
        expect(trigger).toHaveAttribute("aria-expanded", "true");
        expect(trigger).toHaveAttribute("aria-controls", menu.id);
        expect(menu).toHaveClass("fixed");
        expect(menu.style.visibility).toBe("visible");
    });

    it("closes after selecting an item and calls onClose", () => {
        const onSelect = vi.fn();
        const onClose = vi.fn();
        const { trigger } = setup({ onSelect, onClose });

        fireEvent.click(trigger);
        fireEvent.click(screen.getByRole("menuitem", { name: "First item" }));

        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("closes on Escape", () => {
        const { trigger } = setup();

        fireEvent.click(trigger);
        expect(screen.getByRole("menu")).toBeInTheDocument();

        fireEvent.keyDown(document, { key: "Escape" });

        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("closes on outside pointer down but stays open inside", () => {
        const { trigger } = setup();

        fireEvent.click(trigger);
        const menu = screen.getByRole("menu");

        fireEvent.pointerDown(menu);
        expect(screen.getByRole("menu")).toBeInTheDocument();

        fireEvent.pointerDown(document.body);
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("positions the panel below the trigger with a viewport margin", () => {
        const { trigger } = setup();

        fireEvent.click(trigger);
        const menu = screen.getByRole("menu");

        expect(menu.style.top).toBe("12px");
        expect(menu.style.left).toBe("12px");
    });

    it("closes when the trigger is clicked again", () => {
        const { trigger } = setup();

        fireEvent.click(trigger);
        fireEvent.click(trigger);

        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    it("opens with ArrowDown/ArrowUp and moves focus through menu items", () => {
        render(
            <DropdownMenu
                trigger={({ onClick, ...props }) => (
                    <button type="button" onClick={onClick} {...props}>
                        Open menu
                    </button>
                )}
            >
                <button type="button" role="menuitem">
                    First item
                </button>
                <button type="button" role="menuitem">
                    Second item
                </button>
                <button type="button" role="menuitem" disabled>
                    Disabled item
                </button>
                <button type="button" role="menuitem">
                    Last item
                </button>
            </DropdownMenu>,
        );

        const trigger = screen.getByRole("button", { name: "Open menu" });

        fireEvent.keyDown(trigger, { key: "ArrowDown" });
        const first = screen.getByRole("menuitem", { name: "First item" });
        const second = screen.getByRole("menuitem", { name: "Second item" });
        const last = screen.getByRole("menuitem", { name: "Last item" });
        expect(first).toHaveFocus();

        fireEvent.keyDown(first, { key: "ArrowDown" });
        expect(second).toHaveFocus();

        fireEvent.keyDown(second, { key: "ArrowDown" });
        expect(last).toHaveFocus();

        fireEvent.keyDown(last, { key: "ArrowDown" });
        expect(first).toHaveFocus();

        fireEvent.keyDown(first, { key: "End" });
        expect(last).toHaveFocus();

        fireEvent.keyDown(last, { key: "Home" });
        expect(first).toHaveFocus();

        fireEvent.keyDown(first, { key: "ArrowUp" });
        expect(last).toHaveFocus();
    });

    it("opens on ArrowUp focused on the last item and supports menuitemradio", () => {
        render(
            <DropdownMenu
                trigger={({ onClick, ...props }) => (
                    <button type="button" onClick={onClick} {...props}>
                        Open languages
                    </button>
                )}
            >
                <button type="button" role="menuitemradio" aria-checked="true">
                    English
                </button>
                <button type="button" role="menuitemradio" aria-checked="false">
                    Português
                </button>
            </DropdownMenu>,
        );

        const trigger = screen.getByRole("button", {
            name: "Open languages",
        });
        fireEvent.keyDown(trigger, { key: "ArrowUp" });

        const items = screen.getAllByRole("menuitemradio");
        expect(items[1]).toHaveFocus();
    });

    it("Escape and Tab close the menu and restore focus to the trigger", () => {
        render(
            <DropdownMenu
                trigger={({ onClick, ...props }) => (
                    <button type="button" onClick={onClick} {...props}>
                        Open menu
                    </button>
                )}
            >
                <button type="button" role="menuitem">
                    First item
                </button>
                <button type="button" role="menuitem">
                    Second item
                </button>
            </DropdownMenu>,
        );

        const trigger = screen.getByRole("button", { name: "Open menu" });
        fireEvent.click(trigger);
        const first = screen.getByRole("menuitem", { name: "First item" });
        expect(first).toHaveFocus();

        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();

        fireEvent.click(trigger);
        fireEvent.keyDown(screen.getByRole("menuitem", { name: "First item" }), {
            key: "Tab",
        });
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });
});
