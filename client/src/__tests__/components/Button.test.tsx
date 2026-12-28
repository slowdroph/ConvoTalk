import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Button from "../../components/ui/Button";

describe("Button", () => {
    it("uses semantic tokens for every visual variant", () => {
        const { rerender } = render(<Button variant="danger">Delete</Button>);
        expect(screen.getByRole("button", { name: "Delete" })).toHaveClass(
            "bg-danger",
            "text-on-danger",
            "hover:bg-danger-hover",
            "active:bg-danger-active",
        );

        rerender(<Button variant="secondary">Secondary</Button>);
        expect(screen.getByRole("button", { name: "Secondary" })).toHaveClass(
            "border-outline-variant",
            "bg-surface-container-high",
            "text-on-surface",
        );

        rerender(<Button variant="ghost">Ghost</Button>);
        const ghost = screen.getByRole("button", { name: "Ghost" });
        expect(ghost).toHaveClass(
            "text-on-surface-variant",
            "hover:bg-primary-soft",
            "hover:text-primary",
        );
        expect(ghost.className).not.toMatch(
            /bg-(red|zinc|slate|emerald|green)-|text-noir-|hover:bg-white/,
        );
    });

    it("supports loading, disabled, icon, large, and full-width states", () => {
        const onClick = vi.fn();
        const { rerender } = render(
            <Button loading onClick={onClick}>
                Saving
            </Button>,
        );
        const loadingButton = screen.getByRole("button", { name: "Saving" });
        expect(loadingButton).toBeDisabled();
        expect(loadingButton).toHaveAttribute("aria-busy", "true");
        expect(loadingButton.querySelector("[aria-hidden='true']")).not.toBeNull();
        loadingButton.click();
        expect(onClick).not.toHaveBeenCalled();

        rerender(
            <Button size="icon" aria-label="Close" fullWidth>
                X
            </Button>,
        );
        const iconButton = screen.getByRole("button", { name: "Close" });
        expect(iconButton).toHaveClass("min-h-11", "min-w-11", "w-full");

        rerender(<Button size="lg">Large</Button>);
        expect(screen.getByRole("button", { name: "Large" })).toHaveClass(
            "min-h-12",
        );
    });
});
