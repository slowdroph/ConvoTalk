import type { ComponentType } from "react";
import ProfileForm from "../../components/Settings/ProfileForm";
import PasswordForm from "../../components/Settings/PasswordForm";
import SessionManager from "../../components/Settings/SessionManager";
import ThemeToggle from "../../components/Settings/ThemeToggle";
import LanguageSettings from "../../components/Settings/LanguageSettings";
import NotificationSettings from "../../components/Settings/NotificationSettings";
import BlockedUsers from "../../components/Settings/BlockedUsers";
import DangerZoneSection from "./DangerZoneSection";

export type SettingsCategoryId = "account" | "preferences" | "advanced";

export type SettingsSectionId =
    | "account"
    | "security"
    | "sessions"
    | "appearance"
    | "language"
    | "notifications"
    | "blocked"
    | "danger";

export interface SettingsCategory {
    id: SettingsCategoryId;
    labelKey: string;
}

export interface SettingsSection {
    id: SettingsSectionId;
    category: SettingsCategoryId;
    titleKey: string;
    descriptionKey: string;
    component: ComponentType;
}

export const SETTINGS_CATEGORIES: SettingsCategory[] = [
    { id: "account", labelKey: "categories.account" },
    { id: "preferences", labelKey: "categories.preferences" },
    { id: "advanced", labelKey: "categories.advanced" },
];

export const SETTINGS_SECTIONS: SettingsSection[] = [
    {
        id: "account",
        category: "account",
        titleKey: "tabs.account",
        descriptionKey: "tabDescriptions.account",
        component: ProfileForm,
    },
    {
        id: "security",
        category: "account",
        titleKey: "tabs.security",
        descriptionKey: "tabDescriptions.security",
        component: PasswordForm,
    },
    {
        id: "sessions",
        category: "account",
        titleKey: "tabs.sessions",
        descriptionKey: "tabDescriptions.sessions",
        component: SessionManager,
    },
    {
        id: "appearance",
        category: "preferences",
        titleKey: "tabs.appearance",
        descriptionKey: "tabDescriptions.appearance",
        component: ThemeToggle,
    },
    {
        id: "language",
        category: "preferences",
        titleKey: "tabs.language",
        descriptionKey: "tabDescriptions.language",
        component: LanguageSettings,
    },
    {
        id: "notifications",
        category: "preferences",
        titleKey: "tabs.notifications",
        descriptionKey: "tabDescriptions.notifications",
        component: NotificationSettings,
    },
    {
        id: "blocked",
        category: "preferences",
        titleKey: "tabs.blocked",
        descriptionKey: "tabDescriptions.blocked",
        component: BlockedUsers,
    },
    {
        id: "danger",
        category: "advanced",
        titleKey: "tabs.danger",
        descriptionKey: "tabDescriptions.danger",
        component: DangerZoneSection,
    },
];

export function getSettingsSection(
    slug: string | undefined,
): SettingsSection | undefined {
    if (!slug) return undefined;
    return SETTINGS_SECTIONS.find((section) => section.id === slug);
}

export function getSettingsSectionsByCategory(
    categoryId: SettingsCategoryId,
): SettingsSection[] {
    return SETTINGS_SECTIONS.filter(
        (section) => section.category === categoryId,
    );
}
