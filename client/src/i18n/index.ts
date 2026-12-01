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
import ptBRHome from "./locales/pt-BR/home.json";
import ptBRLegal from "./locales/pt-BR/legal.json";
import ptBRErrors from "./locales/pt-BR/errors.json";

import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enChat from "./locales/en/chat.json";
import enSettings from "./locales/en/settings.json";
import enFeed from "./locales/en/feed.json";
import enDiscover from "./locales/en/discover.json";
import enFriends from "./locales/en/friends.json";
import enProfile from "./locales/en/profile.json";
import enHome from "./locales/en/home.json";
import enLegal from "./locales/en/legal.json";
import enErrors from "./locales/en/errors.json";

import esCommon from "./locales/es/common.json";
import esAuth from "./locales/es/auth.json";
import esChat from "./locales/es/chat.json";
import esSettings from "./locales/es/settings.json";
import esFeed from "./locales/es/feed.json";
import esDiscover from "./locales/es/discover.json";
import esFriends from "./locales/es/friends.json";
import esProfile from "./locales/es/profile.json";
import esHome from "./locales/es/home.json";
import esLegal from "./locales/es/legal.json";
import esErrors from "./locales/es/errors.json";

import frCommon from "./locales/fr/common.json";
import frAuth from "./locales/fr/auth.json";
import frChat from "./locales/fr/chat.json";
import frSettings from "./locales/fr/settings.json";
import frFeed from "./locales/fr/feed.json";
import frDiscover from "./locales/fr/discover.json";
import frFriends from "./locales/fr/friends.json";
import frProfile from "./locales/fr/profile.json";
import frHome from "./locales/fr/home.json";
import frLegal from "./locales/fr/legal.json";
import frErrors from "./locales/fr/errors.json";

export { LANGUAGE_STORAGE_KEY };

export const NAMESPACES = [
    "common",
    "auth",
    "chat",
    "settings",
    "feed",
    "discover",
    "profile",
    "home",
    "legal",
    "errors",
    "friends",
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
        home: ptBRHome,
        legal: ptBRLegal,
        errors: ptBRErrors,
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
        home: enHome,
        legal: enLegal,
        errors: enErrors,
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
        home: esHome,
        legal: esLegal,
        errors: esErrors,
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
        home: frHome,
        legal: frLegal,
        errors: frErrors,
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
