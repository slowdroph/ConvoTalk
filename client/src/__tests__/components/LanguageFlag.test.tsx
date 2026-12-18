import { describe, expect, it } from "vitest";
import { render, waitFor } from "@testing-library/react";
import LanguageFlag from "../../components/ui/LanguageFlag";

describe("LanguageFlag", () => {
    it("renderiza a bandeira SVG do país", async () => {
        const { container } = render(
            <LanguageFlag language="pt" fallbackEmoji="🇧🇷" />,
        );

        await waitFor(() =>
            expect(container.querySelector("svg")).not.toBeNull(),
        );
        expect(
            container.querySelector("svg")?.closest('[aria-hidden="true"]'),
        ).not.toBeNull();
    });

    it("renderiza o emoji de fallback quando não há país", () => {
        const { container } = render(
            <LanguageFlag language="libras" fallbackEmoji="🤟" />,
        );

        expect(container.textContent).toBe("🤟");
        expect(container.querySelector("svg")).toBeNull();
    });
});