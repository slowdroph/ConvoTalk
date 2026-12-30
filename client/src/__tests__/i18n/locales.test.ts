import { describe, expect, it } from "vitest";
import { INTEREST_OPTIONS } from "@shared/interests";
import i18n, { NAMESPACES, resources } from "../../i18n";

const BASE_LANGUAGE = "en" as const;
const TARGET_LANGUAGES = ["en", "es", "pt-BR", "fr"] as const;

function flattenKeys(value: unknown, prefix = ""): string[] {
    if (Array.isArray(value)) {
        return value.flatMap((item, index) =>
            flattenKeys(item, prefix ? `${prefix}.${index}` : String(index)),
        );
    }
    if (value && typeof value === "object") {
        return Object.entries(value as Record<string, unknown>).flatMap(
            ([key, child]) =>
                flattenKeys(child, prefix ? `${prefix}.${key}` : key),
        );
    }
    return [prefix];
}

function flattenValues(value: unknown, prefix = ""): Record<string, string> {
    if (Array.isArray(value)) {
        return value.reduce<Record<string, string>>((acc, item, index) => {
            Object.assign(
                acc,
                flattenValues(item, prefix ? `${prefix}.${index}` : String(index)),
            );
            return acc;
        }, {});
    }
    if (value && typeof value === "object") {
        return Object.entries(value as Record<string, unknown>).reduce<
            Record<string, string>
        >((acc, [key, child]) => {
            Object.assign(
                acc,
                flattenValues(child, prefix ? `${prefix}.${key}` : key),
            );
            return acc;
        }, {});
    }
    return { [prefix]: String(value) };
}

function placeholders(value: string): string[] {
    return Array.from(value.matchAll(/\{\{\s*(\w+)\s*\}\}/g))
        .map((match) => match[1])
        .sort();
}

describe("catalog coverage", () => {
    it("translates every profile interest in all languages", () => {
        const ids = INTEREST_OPTIONS.map((option) => option.id).sort();

        for (const language of ["pt-BR", "en", "es", "fr"] as const) {
            expect(
                Object.keys(resources[language].profile.interests).sort(),
                language,
            ).toEqual(ids);
        }
    });
});

describe("pluralized keys", () => {
    it.each(["en", "es", "pt-BR", "fr"] as const)(
        "resolves singular and plural unread conversation labels in %s",
        (language) => {
            const nav = resources[language].common.nav;
            expect(nav.unread_one).toContain("{{count}}");
            expect(nav.unread_other).toContain("{{count}}");
            expect(nav.unread_one).not.toBe(nav.unread_other);

            const t = i18n.getFixedT(language, "common");
            expect(t("nav.unread", { count: 1 })).toBe(
                t("nav.unread_one", { count: 1 }),
            );
            expect(t("nav.unread", { count: 2 })).toBe(
                t("nav.unread_other", { count: 2 }),
            );
        },
    );
});

describe("translation catalogs", () => {
    for (const namespace of NAMESPACES) {
        it(`keeps key parity for namespace "${namespace}"`, () => {
            const base = flattenKeys(
                resources[BASE_LANGUAGE][namespace],
            ).sort();
            expect(base.length).toBeGreaterThan(0);

            for (const language of TARGET_LANGUAGES) {
                const keys = flattenKeys(resources[language][namespace]).sort();
                expect(keys, `${language}/${namespace}`).toEqual(base);
            }
        });

        it(`keeps interpolation parity for namespace "${namespace}"`, () => {
            const base = flattenValues(resources[BASE_LANGUAGE][namespace]);

            for (const language of TARGET_LANGUAGES) {
                const values = flattenValues(resources[language][namespace]);
                for (const [key, value] of Object.entries(base)) {
                    expect(
                        placeholders(values[key] ?? ""),
                        `${language}/${namespace}:${key}`,
                    ).toEqual(placeholders(value));
                }
            }
        });

        it(`has no empty values in namespace "${namespace}"`, () => {
            for (const language of TARGET_LANGUAGES) {
                const values = flattenValues(resources[language][namespace]);
                for (const [key, value] of Object.entries(values)) {
                    expect(
                        value.trim().length,
                        `${language}/${namespace}:${key}`,
                    ).toBeGreaterThan(0);
                }
            }
        });
    }
});
