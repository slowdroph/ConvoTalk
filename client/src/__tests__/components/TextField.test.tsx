import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import TextField from "../../components/ui/TextField";

describe("TextField", () => {
    it("links the label, hint, and input accessibly", () => {
        const ref = createRef<HTMLInputElement>();
        render(
            <TextField
                id="account-email"
                name="email"
                label="Email"
                placeholder="you@example.com"
                hint="We never share your email."
                inputRef={ref}
            />,
        );

        const input = screen.getByLabelText("Email");
        expect(input).toBe(ref.current);
        expect(input).toHaveAttribute("placeholder", "you@example.com");
        expect(input).toHaveAccessibleDescription(
            "We never share your email.",
        );
    });

    it("announces errors and renders trailing controls", () => {
        render(
            <TextField
                id="account-password"
                name="password"
                label="Password"
                error="At least 8 characters"
                trailing={
                    <button type="button" aria-label="Show password">
                        Show
                    </button>
                }
            />,
        );

        const input = screen.getByLabelText("Password");
        expect(input).toHaveAttribute("aria-describedby", "account-password-error");
        expect(screen.getByText("At least 8 characters")).toHaveAttribute(
            "id",
            "account-password-error",
        );
        expect(
            screen.getByRole("button", { name: "Show password" }),
        ).toBeInTheDocument();
    });

    it("uses semantic surface, placeholder, and focus tokens", () => {
        render(
            <TextField id="field" name="field" label="Field" placeholder="Type" />,
        );

        const input = screen.getByLabelText("Field");
        expect(input).toHaveClass(
            "border-outline",
            "bg-surface-container-lowest",
            "text-on-surface",
            "placeholder:text-on-surface-variant",
            "focus-visible:outline-focus-ring",
        );
        expect(input.className).not.toMatch(
            /bg-\[#|text-white|placeholder-(zinc|slate)|emerald-/,
        );
    });
});
