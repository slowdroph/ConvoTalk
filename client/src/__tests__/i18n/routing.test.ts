import { describe, expect, it, beforeEach } from "vitest";
import { LANGUAGE_STORAGE_KEY } from "../../i18n/constants";
import {
    languageFromPath,
    isLocalizablePath,
    localizePath,
    PUBLIC_PATHS,
    stripLocale,
} from "../../i18n/routing";
import {
    readPersistedLanguage,
    resolvePrivateLanguage,
    resolvePublicLanguage,
    resolveRouteLanguage,
} from "../../i18n/languageResolution";

describe("public route language resolution", () => {
    it.each([
        ["/", "en"],
        ["/login", "en"],
        ["/register", "en"],
        ["/es/register", "es"],
        ["/pt-br/register", "pt-BR"],
        ["/fr/register", "fr"],
        ["/terms", "en"],
        ["/privacy", "en"],
        ["/features", "en"],
        ["/how-it-works", "en"],
        ["/architecture", "en"],
        ["/security", "en"],
        ["/forgot-password", "en"],
        ["/en/forgot-password", "en"],
        ["/es/forgot-password", "es"],
        ["/pt-br/forgot-password", "pt-BR"],
        ["/fr/forgot-password", "fr"],
        ["/es", "es"],
        ["/es/login", "es"],
        ["/es/features", "es"],
        ["/pt-br", "pt-BR"],
        ["/pt-br/privacy", "pt-BR"],
        ["/pt-br/security", "pt-BR"],
        ["/fr", "fr"],
        ["/fr/terms", "fr"],
        ["/fr/architecture", "fr"],
        ["/en/terms", "en"],
    ])("resolves %s as %s", (pathname, expected) => {
        expect(resolvePublicLanguage(pathname)).toBe(expected);
    });

    it("returns null for private and unknown routes", () => {
        expect(resolvePublicLanguage("/chat")).toBeNull();
        expect(resolvePublicLanguage("/settings")).toBeNull();
        expect(resolvePublicLanguage("/de")).toBeNull();
        expect(resolvePublicLanguage("/es/this-does-not-exist")).toBeNull();
    });

    it.each([
        ["/es/this-does-not-exist", "es"],
        ["/pt-br/missing/deeper", "pt-BR"],
        ["/fr/missing", "fr"],
        ["/en/missing", "en"],
        ["/es", "es"],
    ])(
        "resolveRouteLanguage keeps the URL locale for %s",
        (pathname, expected) => {
            expect(resolveRouteLanguage(pathname)).toBe(expected);
        },
    );

    it("does not attach a locale to private or unsupported paths", () => {
        expect(resolveRouteLanguage("/chat")).toBeNull();
        expect(resolveRouteLanguage("/friends")).toBeNull();
        expect(resolveRouteLanguage("/this-does-not-exist")).toBeNull();
        expect(resolveRouteLanguage("/de/this-does-not-exist")).toBeNull();
    });

    it("keeps the existing URL utilities consistent", () => {
        expect(languageFromPath("/")).toBeNull();
        expect(languageFromPath("/pt-br/terms")).toBe("pt-BR");
        expect(stripLocale("/fr/privacy")).toBe("/privacy");
        expect(localizePath("es", "/terms")).toBe("/es/terms");
        expect(isLocalizablePath("/pt-br")).toBe(true);
        expect(PUBLIC_PATHS).toContain("/register");
        expect(isLocalizablePath("/pt-br/register")).toBe(true);
        expect(localizePath("es", "/register")).toBe("/es/register");
    });
});

describe("private route language preference cascade", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it("prefers the account preference", () => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, "es");
        expect(resolvePrivateLanguage("fr")).toBe("fr");
    });

    it("falls back to the stored language", () => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, "pt-BR");
        expect(resolvePrivateLanguage()).toBe("pt-BR");
        expect(readPersistedLanguage()).toBe("pt-BR");
    });

    it("ignores unsupported stored values", () => {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, "xx");
        expect(readPersistedLanguage()).toBeNull();
    });
});
