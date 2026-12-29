import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    THEME_STORAGE_KEY,
    SYSTEM_THEME_QUERY,
    applyResolvedTheme,
    getSystemThemeMediaQuery,
    initializeTheme,
    readStoredPreference,
    resolveTheme,
    systemPrefersDark,
    writeStoredPreference,
    type Theme,
} from "../../lib/theme";

const originalMatchMedia = window.matchMedia;
const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(
    window,
    "localStorage",
);

function restoreMatchMedia() {
    if (originalMatchMedia === undefined) {
        delete (window as unknown as { matchMedia?: unknown }).matchMedia;
    } else {
        window.matchMedia = originalMatchMedia;
    }
}

function stubMatchMedia(matches: boolean) {
    window.matchMedia = vi.fn((query: string) => {
        expect(query).toBe(SYSTEM_THEME_QUERY);
        return {
            matches,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        } as unknown as MediaQueryList;
    });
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

beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    document.documentElement.classList.remove("theme-transition");
});

afterEach(() => {
    vi.restoreAllMocks();
    restoreMatchMedia();
    restoreLocalStorage();
});

describe("theme helpers", () => {
    it("reads missing, invalid, and legacy stored preferences safely", () => {
        expect(readStoredPreference()).toBe("system");

        localStorage.setItem(THEME_STORAGE_KEY, "light");
        expect(readStoredPreference()).toBe("light");

        localStorage.setItem(THEME_STORAGE_KEY, "dark");
        expect(readStoredPreference()).toBe("dark");

        localStorage.setItem(THEME_STORAGE_KEY, "system");
        expect(readStoredPreference()).toBe("system");

        localStorage.setItem(THEME_STORAGE_KEY, "sepia");
        expect(readStoredPreference()).toBe("system");

        localStorage.setItem(THEME_STORAGE_KEY, "");
        expect(readStoredPreference()).toBe("system");
    });

    it("falls back to System when localStorage access throws", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        expect(readStoredPreference()).toBe("system");

        Object.defineProperty(window, "localStorage", {
            configurable: true,
            get() {
                throw new Error("blocked");
            },
        });
        expect(readStoredPreference()).toBe("system");
    });

    it("resolves system preference from media, explicit preferences without media", () => {
        stubMatchMedia(true);
        expect(systemPrefersDark()).toBe(true);
        expect(resolveTheme("system")).toBe("dark");
        expect(resolveTheme("light")).toBe("light");
        expect(resolveTheme("dark")).toBe("dark");

        stubMatchMedia(false);
        expect(systemPrefersDark()).toBe(false);
        expect(resolveTheme("system")).toBe("light");
        expect(resolveTheme("light")).toBe("light");
        expect(resolveTheme("dark")).toBe("dark");
    });

    it("falls back to dark for System when matchMedia is unavailable or throws", () => {
        delete (window as unknown as { matchMedia?: unknown }).matchMedia;
        expect(getSystemThemeMediaQuery()).toBeNull();
        expect(systemPrefersDark()).toBe(true);
        expect(resolveTheme("system")).toBe("dark");
        expect(resolveTheme("light")).toBe("light");
        expect(resolveTheme("dark")).toBe("dark");

        window.matchMedia = vi.fn(() => {
            throw new Error("unavailable");
        });
        expect(getSystemThemeMediaQuery()).toBeNull();
        expect(systemPrefersDark()).toBe(true);
        expect(resolveTheme("system")).toBe("dark");
    });

    it("applies only resolved light/dark attributes and color-scheme", () => {
        const root = document.documentElement;

        applyResolvedTheme("light");
        expect(root.dataset.theme).toBe("light");
        expect(root.style.colorScheme).toBe("light");

        applyResolvedTheme("dark");
        expect(root.dataset.theme).toBe("dark");
        expect(root.style.colorScheme).toBe("dark");

        applyResolvedTheme("system" as unknown as Theme);
        expect(root.dataset.theme).toBe("dark");
        expect(root.style.colorScheme).toBe("dark");
        expect(root.classList.contains("theme-transition")).toBe(false);

        expect(() => applyResolvedTheme("light", null)).not.toThrow();
    });

    it("writes preferences safely and reports storage failures", () => {
        const setItem = vi.spyOn(Storage.prototype, "setItem");
        expect(writeStoredPreference("light")).toBe(true);
        expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, "light");
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

        setItem.mockImplementation(() => {
            throw new Error("quota");
        });
        expect(writeStoredPreference("dark")).toBe(false);
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

        Object.defineProperty(window, "localStorage", {
            configurable: true,
            get() {
                throw new Error("blocked");
            },
        });
        expect(writeStoredPreference("system")).toBe(false);
    });

    it("initializes resolved DOM attributes without writing storage or transitioning", () => {
        stubMatchMedia(true);
        const setItem = vi.spyOn(Storage.prototype, "setItem");

        expect(initializeTheme()).toBe("dark");
        expect(document.documentElement.dataset.theme).toBe("dark");
        expect(document.documentElement.style.colorScheme).toBe("dark");
        expect(document.documentElement.classList.contains("theme-transition")).toBe(
            false,
        );
        expect(setItem).not.toHaveBeenCalled();
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

        localStorage.setItem(THEME_STORAGE_KEY, "light");
        setItem.mockClear();
        expect(initializeTheme()).toBe("light");
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(document.documentElement.style.colorScheme).toBe("light");
        expect(setItem).not.toHaveBeenCalled();

        localStorage.setItem(THEME_STORAGE_KEY, "system");
        stubMatchMedia(false);
        setItem.mockClear();
        expect(initializeTheme()).toBe("light");
        expect(document.documentElement.dataset.theme).toBe("light");
        expect(setItem).not.toHaveBeenCalled();
    });
});
