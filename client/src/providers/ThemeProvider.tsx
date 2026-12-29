import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { ThemeContext } from "../contexts/ThemeContext";
import {
    applyResolvedTheme,
    getSystemThemeMediaQuery,
    readStoredPreference,
    resolveTheme,
    writeStoredPreference,
    type Theme,
    type ThemePreference,
} from "../lib/theme";

interface ThemeState {
    preference: ThemePreference;
    theme: Theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<ThemeState>(() => {
        const preference = readStoredPreference();
        return { preference, theme: resolveTheme(preference) };
    });
    const [persistenceError, setPersistenceError] = useState(false);
    const preferenceRef = useRef(state.preference);
    const appliedThemeRef = useRef<Theme | null>(null);

    useEffect(() => {
        preferenceRef.current = state.preference;
    }, [state.preference]);

    useEffect(() => {
        applyResolvedTheme(state.theme);
        const previousTheme = appliedThemeRef.current;
        appliedThemeRef.current = state.theme;
        if (previousTheme === null || previousTheme === state.theme) return;

        const root = document.documentElement;
        root.classList.add("theme-transition");
        const timeout = window.setTimeout(
            () => root.classList.remove("theme-transition"),
            300,
        );
        return () => {
            window.clearTimeout(timeout);
            root.classList.remove("theme-transition");
        };
    }, [state.theme]);

    useEffect(() => {
        if (state.preference !== "system") return;

        const media = getSystemThemeMediaQuery();
        if (!media || typeof media.addEventListener !== "function") return;

        const handleChange = (event: MediaQueryListEvent) => {
            const nextTheme = resolveTheme("system", event.matches);
            setState((previous) =>
                previous.preference === "system" &&
                previous.theme !== nextTheme
                    ? { ...previous, theme: nextTheme }
                    : previous,
            );
        };

        media.addEventListener("change", handleChange);
        return () => media.removeEventListener("change", handleChange);
    }, [state.preference]);

    const setPreference = useCallback((next: ThemePreference) => {
        if (preferenceRef.current === next) return;
        preferenceRef.current = next;
        setState((previous) =>
            previous.preference === next
                ? previous
                : { preference: next, theme: resolveTheme(next) },
        );
        const persisted = writeStoredPreference(next);
        setPersistenceError(!persisted);
    }, []);

    return (
        <ThemeContext.Provider
            value={{
                preference: state.preference,
                theme: state.theme,
                setPreference,
                persistenceError,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}
