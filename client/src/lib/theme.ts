export type ThemePreference = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "convo-talk-theme";
export const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)";

function getLocalStorage(): Storage | null {
    try {
        if (typeof window === "undefined") return null;
        return window.localStorage ?? null;
    } catch {
        return null;
    }
}

export function readStoredPreference(): ThemePreference {
    const storage = getLocalStorage();
    if (!storage) return "system";

    try {
        const stored = storage.getItem(THEME_STORAGE_KEY);
        if (
            stored === "system" ||
            stored === "light" ||
            stored === "dark"
        ) {
            return stored;
        }
    } catch {
        // Storage access can be blocked by the browser.
    }

    return "system";
}

export function writeStoredPreference(preference: ThemePreference): boolean {
    const storage = getLocalStorage();
    if (!storage) return false;

    try {
        storage.setItem(THEME_STORAGE_KEY, preference);
        return true;
    } catch {
        return false;
    }
}

export function getSystemThemeMediaQuery(): MediaQueryList | null {
    try {
        if (
            typeof window === "undefined" ||
            typeof window.matchMedia !== "function"
        ) {
            return null;
        }
        return window.matchMedia(SYSTEM_THEME_QUERY) ?? null;
    } catch {
        return null;
    }
}

export function systemPrefersDark(): boolean {
    const media = getSystemThemeMediaQuery();
    if (!media) return true;
    try {
        return media.matches;
    } catch {
        return true;
    }
}

export function resolveTheme(
    preference: ThemePreference,
    prefersDark: boolean = systemPrefersDark(),
): Theme {
    if (preference === "light" || preference === "dark") {
        return preference;
    }
    return prefersDark ? "dark" : "light";
}

export function applyResolvedTheme(
    theme: Theme,
    root: HTMLElement | null = typeof document !== "undefined"
        ? document.documentElement
        : null,
): void {
    if (!root) return;
    const resolved: Theme = theme === "light" ? "light" : "dark";
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
}

export function initializeTheme(): Theme {
    const preference = readStoredPreference();
    const resolved = resolveTheme(preference);
    applyResolvedTheme(resolved);
    return resolved;
}
