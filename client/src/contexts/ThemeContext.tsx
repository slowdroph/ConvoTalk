import { createContext } from "react";
import type { Theme, ThemePreference } from "../lib/theme";

export type { Theme, ThemePreference };

export interface ThemeContextType {
    preference: ThemePreference;
    theme: Theme;
    setPreference: (preference: ThemePreference) => void;
    persistenceError: boolean;
}

export const ThemeContext = createContext<ThemeContextType | undefined>(
    undefined,
);
