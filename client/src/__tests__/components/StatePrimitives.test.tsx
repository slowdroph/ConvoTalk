import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";

describe("EmptyState", () => {
    it("renders an accessible status with shared surface and text tokens", () => {
        render(
            <EmptyState
                title="Nothing here yet"
                description="Try another filter."
                action={<button type="button">Clear filters</button>}
            />,
        );

        const state = screen.getByRole("status");
        expect(state).toHaveClass(
            "rounded-xl",
            "border-outline-variant",
            "bg-surface-container",
        );
        expect(screen.getByRole("heading", { name: "Nothing here yet" })).toHaveClass(
            "text-on-surface",
        );
        expect(screen.getByText("Try another filter.")).toHaveClass(
            "text-on-surface-variant",
        );
        expect(screen.getByRole("button", { name: "Clear filters" })).toBeVisible();
    });
});

describe("ErrorState", () => {
    it("renders an alert with semantic error text and an optional action", () => {
        render(
            <ErrorState
                message="Could not load results."
                action={<button type="button">Retry</button>}
            />,
        );

        const alert = screen.getByRole("alert");
        expect(alert).toHaveClass(
            "rounded-xl",
            "border-outline-variant",
            "bg-surface-container",
        );
        expect(screen.getByText("Could not load results.")).toHaveClass("text-error");
        expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
    });
});
