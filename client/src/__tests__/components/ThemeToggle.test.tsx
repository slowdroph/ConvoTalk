import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ThemeToggle from "../../components/Settings/ThemeToggle";
import i18n from "../../i18n";

const { toggleThemeMock } = vi.hoisted(() => ({
    toggleThemeMock: vi.fn(),
}));

vi.mock("../../hooks/useTheme", () => ({
    useTheme: () => ({ theme: "dark", toggleTheme: toggleThemeMock }),
}));

beforeEach(() => {
    vi.clearAllMocks();
});

describe("ThemeToggle", () => {
    it("expõe nome, descrição e estado do switch", () => {
        render(<ThemeToggle />);

        const toggle = screen.getByRole("switch", {
            name: i18n.t("settings:theme.darkMode"),
        });
        expect(toggle).toHaveClass("h-11", "w-11");
        expect(toggle).toHaveAttribute("aria-checked", "true");
        expect(toggle).toHaveAccessibleDescription(
            i18n.t("settings:theme.darkHint"),
        );

        fireEvent.click(toggle);
        expect(toggleThemeMock).toHaveBeenCalledTimes(1);
    });
});
