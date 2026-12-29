import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ThemeToggle from "../../components/Settings/ThemeToggle";
import i18n from "../../i18n";
import type { Theme, ThemePreference } from "../../lib/theme";

const { setPreferenceMock, mockState } = vi.hoisted(() => ({
    setPreferenceMock: vi.fn(),
    mockState: {
        preference: "system" as ThemePreference,
        theme: "dark" as Theme,
        persistenceError: false,
    },
}));

vi.mock("../../hooks/useTheme", () => ({
    useTheme: () => ({
        preference: mockState.preference,
        theme: mockState.theme,
        setPreference: setPreferenceMock,
        persistenceError: mockState.persistenceError,
    }),
}));

beforeEach(() => {
    vi.clearAllMocks();
    mockState.preference = "system";
    mockState.theme = "dark";
    mockState.persistenceError = false;
});

function t(key: string, options?: Record<string, unknown>) {
    return i18n.t(key, { ns: "settings", ...options });
}

describe("ThemeToggle", () => {
    it("renders three native radios in a labelled fieldset with accessible descriptions", () => {
        render(<ThemeToggle />);

        const group = screen.getByRole("group", { name: t("theme.legend") });
        expect(
            within(group).getAllByRole("radio").map((radio) => radio.getAttribute("value")),
        ).toEqual(["system", "light", "dark"]);
        expect(screen.queryByRole("switch")).not.toBeInTheDocument();

        const system = screen.getByRole("radio", { name: t("theme.system") });
        const light = screen.getByRole("radio", { name: t("theme.light") });
        const dark = screen.getByRole("radio", { name: t("theme.dark") });

        expect(system).toBeChecked();
        expect(light).not.toBeChecked();
        expect(dark).not.toBeChecked();
        expect(system).toHaveAccessibleDescription(t("theme.systemHint"));
        expect(light).toHaveAccessibleDescription(t("theme.lightHint"));
        expect(dark).toHaveAccessibleDescription(t("theme.darkHint"));
        expect(group).toHaveAccessibleDescription(
            t("theme.currentSystem", { theme: t("theme.dark") }),
        );

        for (const radio of [system, light, dark]) {
            expect(radio).toHaveAttribute("type", "radio");
            expect(radio).toHaveAttribute("name", "theme-preference");
            expect(radio).toHaveClass("h-full", "w-full");
            expect(radio.closest("label")).toHaveClass("min-h-11");
        }
    });

    it("applies the preference on click and keyboard arrow navigation", async () => {
        const user = userEvent.setup();
        render(<ThemeToggle />);

        await user.click(screen.getByText(t("theme.light"), { exact: true }));
        expect(setPreferenceMock).toHaveBeenLastCalledWith("light");

        const system = screen.getByRole("radio", { name: t("theme.system") });
        system.focus();
        expect(system).toHaveFocus();
        await user.keyboard("{ArrowDown}");
        expect(setPreferenceMock).toHaveBeenLastCalledWith("light");
    });

    it("reflects an explicit dark preference and effective theme text", () => {
        mockState.preference = "light";
        mockState.theme = "dark";
        render(<ThemeToggle />);

        expect(screen.getByRole("radio", { name: t("theme.light") })).toBeChecked();
        expect(screen.getByRole("radio", { name: t("theme.system") })).not.toBeChecked();
        expect(screen.getByRole("group", { name: t("theme.legend") })).toHaveAccessibleDescription(
            t("theme.current", { theme: t("theme.dark") }),
        );
    });

    it("shows a localized persistence warning without blocking selection", () => {
        mockState.preference = "system";
        mockState.theme = "light";
        mockState.persistenceError = true;
        render(<ThemeToggle />);

        expect(screen.getByRole("alert")).toHaveTextContent(
            t("theme.persistenceWarning"),
        );
        const light = screen.getByRole("radio", { name: t("theme.light") });
        expect(light).not.toBeChecked();
        fireEvent.click(light);
        expect(setPreferenceMock).toHaveBeenCalledWith("light");
    });

    it("omits the persistence warning when disabled", () => {
        render(<ThemeToggle />);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});
