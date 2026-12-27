import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Button from "../../components/ui/Button";
import AuthSubmitButton from "../../components/Auth/AuthSubmitButton";

const solidActionClasses = [
    "bg-primary",
    "text-on-primary",
    "hover:bg-primary-hover",
    "active:bg-primary-active",
    "focus-visible:outline-focus-ring",
];

describe("primary action primitives", () => {
    it("uses semantic tokens for the shared Button primary variant", () => {
        render(<Button variant="primary">Save</Button>);

        const button = screen.getByRole("button", { name: "Save" });
        expect(button).toHaveClass(...solidActionClasses);
        expect(button.className).not.toMatch(/bg-(green|emerald)-|text-white|bg-\[#/);
    });

    it("uses semantic tokens and currentColor feedback for auth submits", () => {
        const { container } = render(
            <AuthSubmitButton
                loading
                label="Log in"
                loadingLabel="Logging in"
            />,
        );

        const button = screen.getByRole("button", { name: "Logging in" });
        const spinner = container.querySelector("span[aria-hidden='true']");
        expect(button).toHaveClass(...solidActionClasses);
        expect(spinner).toHaveClass("border-current/40", "border-t-current");
        expect(button.className).not.toMatch(
            /bg-\[#|text-white|bg-emerald-|focus-visible:outline-none/,
        );
    });
});
