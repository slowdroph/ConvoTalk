import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import PresenceDot from "../../components/ui/PresenceDot";

describe("PresenceDot", () => {
    it("uses presence tokens and decorative semantics without a label", () => {
        const { rerender, container } = render(<PresenceDot online />);
        const dot = container.firstElementChild as HTMLElement;
        expect(dot).toHaveClass("bg-presence-online", "h-3", "w-3");
        expect(dot).toHaveAttribute("aria-hidden", "true");
        expect(dot).not.toHaveAttribute("role");

        rerender(<PresenceDot online={false} size="xs" />);
        expect(container.firstElementChild).toHaveClass(
            "bg-presence-offline",
            "h-2",
            "w-2",
        );
    });

    it("exposes a named status when a label is provided", () => {
        render(<PresenceDot online label="Online" size="lg" />);
        const dot = screen.getByRole("status", { name: "Online" });
        expect(dot).toHaveClass("bg-presence-online", "h-3.5", "w-3.5");
        expect(dot).not.toHaveAttribute("aria-hidden");
    });
});
