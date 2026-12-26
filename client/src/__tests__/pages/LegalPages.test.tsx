import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import i18n, { resources } from "../../i18n";
import type { LanguageCode } from "@shared/i18n";
import PrivacyPage from "../../pages/PrivacyPage";
import TermsPage from "../../pages/TermsPage";

vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => null,
}));

const LANGUAGES: LanguageCode[] = ["pt-BR", "en", "es", "fr"];

const SECTION_6_KEYS = [
    "privacy.s6Title",
    "privacy.s6Text1",
    "privacy.s6Text2",
    "privacy.s6Text3",
    "terms.s6Title",
    "terms.s6Text1",
    "terms.s6Text2",
    "terms.s6Text3",
];

const RAW_KEY_PATTERN =
    /(?:privacy|terms)\.[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*/;

function legalPath(language: LanguageCode, path: "/privacy" | "/terms") {
    const prefix =
        language === "pt-BR" ? "/pt-br" : language === "en" ? "" : `/${language}`;
    return `${prefix}${path}`;
}

function getLegalValue(language: LanguageCode, key: string): unknown {
    const legal = resources[language].legal as unknown as Record<string, unknown>;
    return key.split(".").reduce<unknown>(
        (value, part) =>
            value && typeof value === "object"
                ? (value as Record<string, unknown>)[part]
                : undefined,
        legal,
    );
}

function expectTranslated(language: LanguageCode, key: string) {
    const value = getLegalValue(language, key);
    if (Array.isArray(value)) {
        expect(value.length, `${language}:${key}`).toBeGreaterThan(0);
        for (const item of value) {
            expect(typeof item, `${language}:${key} item`).toBe("string");
            expect(
                (item as string).trim().length,
                `${language}:${key} item`,
            ).toBeGreaterThan(0);
        }
        return;
    }
    expect(typeof value, `${language}:${key}`).toBe("string");
    expect((value as string).trim().length, `${language}:${key}`).toBeGreaterThan(0);
    expect(value as string).not.toMatch(/^(privacy|terms)\./);
}

function renderLegal(path: string, node: ReactNode) {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
        </HelmetProvider>,
    );
}

afterEach(() => {
    cleanup();
});

describe("legal pages translations", () => {
    it.each(LANGUAGES)("%s section 6 keys are translated", async (language) => {
        await i18n.changeLanguage(language);
        for (const key of SECTION_6_KEYS) {
            expectTranslated(language, key);
        }
    });

    it.each(LANGUAGES)(
        "%s renders no raw translation keys on legal pages",
        async (language) => {
            await i18n.changeLanguage(language);

            const privacy = renderLegal(
                legalPath(language, "/privacy"),
                <PrivacyPage />,
            );
            expect(document.body.textContent).not.toMatch(RAW_KEY_PATTERN);
            expect(document.body.textContent).toContain(
                getLegalValue(language, "privacy.s6Text3") as string,
            );
            privacy.unmount();

            const terms = renderLegal(
                legalPath(language, "/terms"),
                <TermsPage />,
            );
            expect(document.body.textContent).not.toMatch(RAW_KEY_PATTERN);
            expect(document.body.textContent).toContain(
                getLegalValue(language, "terms.s6Text3") as string,
            );
            terms.unmount();
        },
    );
});
