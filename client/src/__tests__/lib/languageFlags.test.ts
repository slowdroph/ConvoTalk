import { describe, expect, it } from "vitest";
import {
    LANGUAGE_COUNTRY_CODES,
    LANGUAGE_OPTIONS,
    getLanguageCountryCode,
} from "@shared/profile";
import { FLAG_LOADERS } from "../../components/ui/flagLoaders";

describe("mapeamento de bandeiras de idiomas", () => {
    it("cobre todos os idiomas do catálogo", () => {
        const ids = LANGUAGE_OPTIONS.map((language) => language.id);

        expect(Object.keys(LANGUAGE_COUNTRY_CODES).sort()).toEqual(
            [...ids].sort(),
        );
    });

    it("usa apenas países com bandeira disponível", () => {
        for (const code of Object.values(LANGUAGE_COUNTRY_CODES)) {
            if (code === null) continue;
            expect(FLAG_LOADERS).toHaveProperty(code);
        }
    });

    it("mantém apenas idiomas sem país como fallback de emoji", () => {
        const withoutCountry = LANGUAGE_OPTIONS.filter(
            (language) => LANGUAGE_COUNTRY_CODES[language.id] === null,
        ).map((language) => language.id);

        expect(withoutCountry).toEqual(["libras", "eo", "la"]);
    });

    it("resolve os códigos esperados", () => {
        expect(getLanguageCountryCode("pt")).toBe("BR");
        expect(getLanguageCountryCode("en")).toBe("US");
        expect(getLanguageCountryCode("ca")).toBe("AD");
        expect(getLanguageCountryCode("libras")).toBeNull();
    });
});