import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../../providers/ThemeProvider";
import { useTheme } from "../../hooks/useTheme";
import {
    SYSTEM_THEME_QUERY,
    THEME_STORAGE_KEY,
    type Theme,
    type ThemePreference,
} from "../../lib/theme";

const originalMatchMedia = window.matchMedia;
const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(
    window,
    "localStorage",
);

interface FakeMedia {
    matches: boolean;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
}

function installMedia(initialMatches: boolean) {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const addEventListener = vi.fn(
        (type: string, listener: (event: MediaQueryListEvent) => void) => {
            if (type === "change") listeners.add(listener);
        },
    );
    const removeEventListener = vi.fn(
        (type: string, listener: (event: MediaQueryListEvent) => void) => {
            if (type === "change") listeners.delete(listener);
        },
    );
    const media = {
        matches: initialMatches,
        media: SYSTEM_THEME_QUERY,
        addEventListener,
        removeEventListener,
    } as unknown as FakeMedia;

    window.matchMedia = vi.fn((query: string) => {
        expect(query).toBe(SYSTEM_THEME_QUERY);
        return media as unknown as MediaQueryList;
    });

    return {
        media,
        listeners,
        addEventListener,
        removeEventListener,
        setMatches(matches: boolean) {
            this.media.matches = matches;
        },
        emit(matches: boolean) {
            this.media.matches = matches;
            const event = {
                matches,
                media: this.media,
            } as unknown as MediaQueryListEvent;
            for (const listener of Array.from(listeners)) {
                listener(event);
            }
        },
    };
}

function restoreMatchMedia() {
    if (originalMatchMedia === undefined) {
        delete (window as unknown as { matchMedia?: unknown }).matchMedia;
    } else {
        window.matchMedia = originalMatchMedia;
    }
}

function restoreLocalStorage() {
    if (originalLocalStorageDescriptor) {
        Object.defineProperty(
            window,
            "localStorage",
            originalLocalStorageDescriptor,
        );
    }
}

function Probe() {
    const { preference, theme, setPreference, persistenceError } = useTheme();
    return (
        <div>
            <span data-testid="state">
                {`${preference}:${theme}:${String(persistenceError)}`}
            </span>
            <button type="button" onClick={() => setPreference("system")}>
                set-system
            </button>
            <button type="button" onClick={() => setPreference("light")}>
                set-light
            </button>
            <button type="button" onClick={() => setPreference("dark")}>
                set-dark
            </button>
            <button
                type="button"
                onClick={() => setPreference(preference as ThemePreference)}
            >
                set-same
            </button>
        </div>
    );
}

function renderProvider(strict = false) {
    const tree = (
        <ThemeProvider>
            <Probe />
        </ThemeProvider>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

function expectState(
    preference: ThemePreference,
    theme: Theme,
    persistenceError = false,
) {
    expect(screen.getByTestId("state")).toHaveTextContent(
        `${preference}:${theme}:${String(persistenceError)}`,
    );
}

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    restoreMatchMedia();
    restoreLocalStorage();
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    document.documentElement.classList.remove("theme-transition");
});

describe("ThemeProvider", () => {
    it("boots in System from missing storage without writing or transitioning", () => {
        const media = installMedia(true);
        const setItem = vi.spyOn(Storage.prototype, "setItem");

        renderProvider();

        expectState("system", "dark");
        expect(media.addEventListener).toHaveBeenCalledTimes(1);
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(document.documentElement.style.colorScheme).toBe("dark");
        expect(document.documentElement.classList.contains("theme-transition")).toBe(
            false,
        );
        expect(setItem).not.toHaveBeenCalled();
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    });

    it("preserves legacy explicit light and dark values without following media", () => {
        const media = installMedia(true);
        localStorage.setItem(THEME_STORAGE_KEY, "light");
        const first = renderProvider();

        expectState("light", "light");
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(media.addEventListener).not.toHaveBeenCalled();

        first.unmount();
        restoreMatchMedia();

        const lightMedia = installMedia(false);
        localStorage.setItem(THEME_STORAGE_KEY, "dark");
        renderProvider();

        expectState("dark", "dark");
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(lightMedia.addEventListener).not.toHaveBeenCalled();
    });

    it("keeps System live without writing storage and updates DOM attributes", () => {
        localStorage.setItem(THEME_STORAGE_KEY, "system");
        const media = installMedia(true);
        const setItem = vi.spyOn(Storage.prototype, "setItem");

        renderProvider();
        expectState("system", "dark");
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(document.documentElement.style.colorScheme).toBe("dark");

        act(() => media.emit(false));
        expectState("system", "light");
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(document.documentElement.style.colorScheme).toBe("light");

        act(() => media.emit(true));
        expectState("system", "dark");
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(document.documentElement.style.colorScheme).toBe("dark");

        expect(setItem).not.toHaveBeenCalled();
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");
    });

    it("writes explicit selections, detaches media in explicit modes, and reattaches for System", () => {
        localStorage.setItem(THEME_STORAGE_KEY, "system");
        const media = installMedia(true);
        renderProvider();

        const firstHandler = media.addEventListener.mock.calls[0][1];
        expect(media.listeners.size).toBe(1);

        fireEvent.click(screen.getByRole("button", { name: "set-light" }));
        expectState("light", "light");
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
        expect(media.removeEventListener).toHaveBeenCalledWith(
            "change",
            firstHandler,
        );
        expect(media.listeners.size).toBe(0);
        expect(document.documentElement.dataset.theme).toBe("light");

        act(() => media.emit(false));
        expectState("light", "light");

        fireEvent.click(screen.getByRole("button", { name: "set-system" }));
        expectState("system", "light");
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");
        expect(media.listeners.size).toBe(1);

        act(() => media.emit(true));
        expectState("system", "dark");

        const secondHandler = media.addEventListener.mock.calls[1][1];
        fireEvent.click(screen.getByRole("button", { name: "set-dark" }));
        expectState("dark", "dark");
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
        expect(media.removeEventListener).toHaveBeenCalledWith(
            "change",
            secondHandler,
        );
        expect(media.listeners.size).toBe(0);
        expect(document.documentElement.dataset.theme).toBe("dark");
    });

    it("keeps a single media listener under StrictMode and removes it on unmount", () => {
        localStorage.setItem(THEME_STORAGE_KEY, "system");
        const media = installMedia(true);
        const { unmount } = renderProvider(true);

        expect(media.listeners.size).toBe(1);
        expect(media.addEventListener).toHaveBeenCalledTimes(2);
        expect(media.removeEventListener).toHaveBeenCalledTimes(1);

        act(() => media.emit(false));
        expectState("system", "light");
        expect(document.documentElement.dataset.theme).toBe("light");

        unmount();
        expect(media.listeners.size).toBe(0);
        expect(media.removeEventListener).toHaveBeenCalledTimes(2);
    });

    it("falls back to dark without media and still allows explicit choices", () => {
        localStorage.setItem(THEME_STORAGE_KEY, "system");
        delete (window as unknown as { matchMedia?: unknown }).matchMedia;
        renderProvider();

        expectState("system", "dark");
        expect(document.documentElement.dataset.theme).toBe("dark");

        fireEvent.click(screen.getByRole("button", { name: "set-light" }));
        expectState("light", "light");
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

        window.matchMedia = vi.fn(() => {
            throw new Error("unavailable");
        });
        fireEvent.click(screen.getByRole("button", { name: "set-system" }));
        expectState("system", "dark");
        expect(document.documentElement.dataset.theme).toBe("dark");
    });

    it("does not write or throw when reading storage fails", () => {
        const media = installMedia(false);
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        const setItem = vi.spyOn(Storage.prototype, "setItem");

        renderProvider();
        expectState("system", "light");
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(media.listeners.size).toBe(1);
        expect(setItem).not.toHaveBeenCalled();
    });

    it("keeps a failed write active for the session and clears the warning after a later success", () => {
        const media = installMedia(true);
        const originalSetItem = Storage.prototype.setItem;
        const setItem = vi
            .spyOn(Storage.prototype, "setItem")
            .mockImplementation(() => {
                throw new Error("quota");
            });
        renderProvider();

        fireEvent.click(screen.getByRole("button", { name: "set-light" }));
        expectState("light", "light", true);
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(setItem).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "set-same" }));
        expectState("light", "light", true);
        expect(setItem).toHaveBeenCalledTimes(1);

        setItem.mockImplementation(function (
            this: Storage,
            key: string,
            value: string,
        ) {
            return originalSetItem.call(this, key, value);
        });
        fireEvent.click(screen.getByRole("button", { name: "set-dark" }));
        expectState("dark", "dark", false);
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
        expect(media.listeners.size).toBe(0);
    });

    it("does not write when selecting the current preference", () => {
        installMedia(true);
        const setItem = vi.spyOn(Storage.prototype, "setItem");
        renderProvider();
        expectState("system", "dark");

        fireEvent.click(screen.getByRole("button", { name: "set-system" }));
        expectState("system", "dark");
        expect(setItem).not.toHaveBeenCalled();
    });

    it("adds the transition class only after a mounted theme change", () => {
        vi.useFakeTimers();
        localStorage.setItem(THEME_STORAGE_KEY, "system");
        installMedia(true);
        renderProvider();

        expect(document.documentElement.classList.contains("theme-transition")).toBe(
            false,
        );

        fireEvent.click(screen.getByRole("button", { name: "set-light" }));
        expect(document.documentElement.classList.contains("theme-transition")).toBe(
            true,
        );

        act(() => {
            vi.advanceTimersByTime(300);
        });
        expect(document.documentElement.classList.contains("theme-transition")).toBe(
            false,
        );
    });
});
