import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import {
    DEFAULT_LANGUAGE,
    FALLBACK_LANGUAGE,
    normalizeLanguage,
    SUPPORTED_LANGUAGES,
} from "@shared/i18n";
import { LANGUAGE_STORAGE_KEY } from "./constants";
import { currentPathname, resolveInitialLanguage } from "./languageResolution";

import ptBRCommon from "./locales/pt-BR/common.json";
import ptBRAuth from "./locales/pt-BR/auth.json";
import ptBRChat from "./locales/pt-BR/chat.json";
import ptBRSettings from "./locales/pt-BR/settings.json";
import ptBRFeed from "./locales/pt-BR/feed.json";
import ptBRDiscover from "./locales/pt-BR/discover.json";
import ptBRFriends from "./locales/pt-BR/friends.json";
import ptBRProfile from "./locales/pt-BR/profile.json";
import ptBRActivity from "./locales/pt-BR/activity.json";
import ptBRHome from "./locales/pt-BR/home.json";
import ptBRLegal from "./locales/pt-BR/legal.json";
import ptBRErrors from "./locales/pt-BR/errors.json";
import ptBRFeatures from "./locales/pt-BR/features.json";
import ptBRHowItWorks from "./locales/pt-BR/howItWorks.json";
import ptBRArchitecture from "./locales/pt-BR/architecture.json";
import ptBRSecurity from "./locales/pt-BR/security.json";

import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enChat from "./locales/en/chat.json";
import enSettings from "./locales/en/settings.json";
import enFeed from "./locales/en/feed.json";
import enDiscover from "./locales/en/discover.json";
import enFriends from "./locales/en/friends.json";
import enProfile from "./locales/en/profile.json";
import enActivity from "./locales/en/activity.json";
import enHome from "./locales/en/home.json";
import enLegal from "./locales/en/legal.json";
import enErrors from "./locales/en/errors.json";
import enFeatures from "./locales/en/features.json";
import enHowItWorks from "./locales/en/howItWorks.json";
import enArchitecture from "./locales/en/architecture.json";
import enSecurity from "./locales/en/security.json";

import esCommon from "./locales/es/common.json";
import esAuth from "./locales/es/auth.json";
import esChat from "./locales/es/chat.json";
import esSettings from "./locales/es/settings.json";
import esFeed from "./locales/es/feed.json";
import esDiscover from "./locales/es/discover.json";
import esFriends from "./locales/es/friends.json";
import esProfile from "./locales/es/profile.json";
import esActivity from "./locales/es/activity.json";
import esHome from "./locales/es/home.json";
import esLegal from "./locales/es/legal.json";
import esErrors from "./locales/es/errors.json";
import esFeatures from "./locales/es/features.json";
import esHowItWorks from "./locales/es/howItWorks.json";
import esArchitecture from "./locales/es/architecture.json";
import esSecurity from "./locales/es/security.json";

import frCommon from "./locales/fr/common.json";
import frAuth from "./locales/fr/auth.json";
import frChat from "./locales/fr/chat.json";
import frSettings from "./locales/fr/settings.json";
import frFeed from "./locales/fr/feed.json";
import frDiscover from "./locales/fr/discover.json";
import frFriends from "./locales/fr/friends.json";
import frProfile from "./locales/fr/profile.json";
import frActivity from "./locales/fr/activity.json";
import frHome from "./locales/fr/home.json";
import frLegal from "./locales/fr/legal.json";
import frErrors from "./locales/fr/errors.json";
import frFeatures from "./locales/fr/features.json";
import frHowItWorks from "./locales/fr/howItWorks.json";
import frArchitecture from "./locales/fr/architecture.json";
import frSecurity from "./locales/fr/security.json";

export { LANGUAGE_STORAGE_KEY };

export const NAMESPACES = [
    "common",
    "auth",
    "chat",
    "settings",
    "feed",
    "discover",
    "profile",
    "activity",
    "home",
    "legal",
    "errors",
    "friends",
    "features",
    "howItWorks",
    "architecture",
    "security",
] as const;

export const resources = {
    "pt-BR": {
        common: ptBRCommon,
        auth: ptBRAuth,
        chat: ptBRChat,
        settings: ptBRSettings,
        feed: ptBRFeed,
        discover: ptBRDiscover,
        friends: ptBRFriends,
        profile: ptBRProfile,
        activity: ptBRActivity,
        home: ptBRHome,
        legal: ptBRLegal,
        errors: ptBRErrors,
        features: ptBRFeatures,
        howItWorks: ptBRHowItWorks,
        architecture: ptBRArchitecture,
        security: ptBRSecurity,
    },
    en: {
        common: enCommon,
        auth: enAuth,
        chat: enChat,
        settings: enSettings,
        feed: enFeed,
        discover: enDiscover,
        friends: enFriends,
        profile: enProfile,
        activity: enActivity,
        home: enHome,
        legal: enLegal,
        errors: enErrors,
        features: enFeatures,
        howItWorks: enHowItWorks,
        architecture: enArchitecture,
        security: enSecurity,
    },
    es: {
        common: esCommon,
        auth: esAuth,
        chat: esChat,
        settings: esSettings,
        feed: esFeed,
        discover: esDiscover,
        friends: esFriends,
        profile: esProfile,
        activity: esActivity,
        home: esHome,
        legal: esLegal,
        errors: esErrors,
        features: esFeatures,
        howItWorks: esHowItWorks,
        architecture: esArchitecture,
        security: esSecurity,
    },
    fr: {
        common: frCommon,
        auth: frAuth,
        chat: frChat,
        settings: frSettings,
        feed: frFeed,
        discover: frDiscover,
        friends: frFriends,
        profile: frProfile,
        activity: frActivity,
        home: frHome,
        legal: frLegal,
        errors: frErrors,
        features: frFeatures,
        howItWorks: frHowItWorks,
        architecture: frArchitecture,
        security: frSecurity,
    },
} as const;

void i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: resolveInitialLanguage(currentPathname()),
        supportedLngs: [...SUPPORTED_LANGUAGES],
        fallbackLng: FALLBACK_LANGUAGE,
        load: "currentOnly",
        defaultNS: "common",
        ns: [...NAMESPACES],
        initAsync: false,
        returnNull: false,
        returnEmptyString: false,
        interpolation: {
            escapeValue: false,
        },
        react: {
            useSuspense: false,
        },
    });

if (typeof document !== "undefined") {
    document.documentElement.lang = normalizeLanguage(i18n.language);
}

i18n.on("languageChanged", (language) => {
    const normalized = normalizeLanguage(language);
    if (typeof document !== "undefined") {
        document.documentElement.lang = normalized;
    }
});

export default i18n;

export { DEFAULT_LANGUAGE };
