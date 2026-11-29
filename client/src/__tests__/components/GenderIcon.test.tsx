import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import GenderIcon from "../../components/ui/GenderIcon";

describe("GenderIcon", () => {
    it("renderiza um svg decorativo para ids conhecidos", () => {
        const { container } = render(<GenderIcon id="woman" />);

        const svg = container.querySelector("svg");
        expect(svg).not.toBeNull();
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg?.querySelectorAll("path, circle").length).toBeGreaterThan(0);
    });

    it("não renderiza nada para ids desconhecidos", () => {
        const { container } = render(<GenderIcon id="unknown" />);

        expect(container).toBeEmptyDOMElement();
    });
});
