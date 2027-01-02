import { describe, expect, it } from "vitest";
import { INTEREST_OPTIONS } from "@shared/interests";
import i18n, { NAMESPACES, resources } from "../../i18n";

const BASE_LANGUAGE = "en" as const;
const TARGET_LANGUAGES = ["en", "es", "pt-BR", "fr"] as const;

const WS3_CHAT_KEYS = [
    "sidebar.sections.archived",
    "sidebar.archived.entryAria",
    "sidebar.archived.entryAriaUnread",
    "sidebar.archived.unreadHint",
    "sidebar.archived.back",
    "sidebar.archived.empty",
    "sidebar.actions.menuFor",
    "sidebar.actions.pin",
    "sidebar.actions.unpin",
    "sidebar.actions.mute",
    "sidebar.actions.unmute",
    "sidebar.actions.markUnread",
    "sidebar.actions.archive",
    "sidebar.actions.unarchive",
    "sidebar.cues.pinned",
    "sidebar.cues.muted",
    "sidebar.cues.manualUnread",
    "sidebar.feedback.pinSuccess",
    "sidebar.feedback.unpinSuccess",
    "sidebar.feedback.muteSuccess",
    "sidebar.feedback.unmuteSuccess",
    "sidebar.feedback.markUnreadSuccess",
    "sidebar.feedback.archiveSuccess",
    "sidebar.feedback.unarchiveSuccess",
    "sidebar.feedback.deleteSuccess",
    "sidebar.feedback.leaveSuccess",
    "sidebar.feedback.preferenceError",
    "sidebar.feedback.unreadError",
    "sidebar.feedback.archiveError",
    "notifications.mentionTitle",
    "readSync.error",
] as const;

const WS3_LONG_COPY_KEYS = [
    "sidebar.archived.entryAriaUnread",
    "sidebar.archived.unreadHint",
    "sidebar.feedback.preferenceError",
    "sidebar.feedback.unreadError",
    "sidebar.feedback.archiveError",
    "readSync.error",
] as const;

const PLURAL_STEMS = [
    "nav.unread",
    "sidebar.badge.unread",
    "sidebar.badge.mentions",
    "group.memberCount",
    "suggestions.userCount",
    "newConversation.resultCount",
    "newConversation.participantCount",
    "sidebar.active",
    "createGroup.selected",
    "badge.unread",
    "badge.lowerBound",
] as const;

const DISTINCT_PLURAL_STEMS = [
    "nav.unread",
    "sidebar.badge.unread",
    "sidebar.badge.mentions",
    "group.memberCount",
    "suggestions.userCount",
    "newConversation.resultCount",
    "newConversation.participantCount",
    "badge.unread",
    "badge.lowerBound",
] as const;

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

function flattenObject(value: unknown, prefix = ""): Record<string, string> {
    return flattenValues(value, prefix);
}

describe("catalog coverage", () => {
    it("translates every profile interest in all languages", () => {
        const ids = INTEREST_OPTIONS.map((option) => option.id).sort();

        for (const language of TARGET_LANGUAGES) {
            expect(
                Object.keys(resources[language].profile.interests).sort(),
                language,
            ).toEqual(ids);
        }
    });
});

describe("pluralized keys", () => {
    it.each(TARGET_LANGUAGES)(
        "provides both English plural forms and resolves them in %s",
        (language) => {
            const common = resources[language].common;
            expect(common.nav.unread_one).toContain("{{count}}");
            expect(common.nav.unread_other).toContain("{{count}}");
            expect(common.nav.unread_one).not.toBe(
                common.nav.unread_other,
            );

            const chat = flattenObject(resources[language].chat);
            const commonFlat = flattenObject(resources[language].common);
            const activityFlat = flattenObject(resources[language].activity);
            const all = { ...chat, ...commonFlat, ...activityFlat };
            for (const stem of PLURAL_STEMS) {
                expect(all[`${stem}_one`], `${language}:${stem}_one`).toContain(
                    "{{count}}",
                );
                expect(
                    all[`${stem}_other`],
                    `${language}:${stem}_other`,
                ).toContain("{{count}}");
            }

            const tCommon = i18n.getFixedT(language, "common");
            expect(tCommon("nav.unread", { count: 1 })).toBe(
                tCommon("nav.unread_one", { count: 1 }),
            );
            expect(tCommon("nav.unread", { count: 2 })).toBe(
                tCommon("nav.unread_other", { count: 2 }),
            );

            const tActivity = i18n.getFixedT(language, "activity");
            expect(tActivity("badge.unread", { count: 1 })).toBe(
                tActivity("badge.unread_one", { count: 1 }),
            );
            expect(tActivity("badge.unread", { count: 2 })).toBe(
                tActivity("badge.unread_other", { count: 2 }),
            );
            expect(tActivity("badge.lowerBound", { count: 5 })).toBe(
                tActivity("badge.lowerBound_other", { count: 5 }),
            );
        },
    );

    it.each(TARGET_LANGUAGES)(
        "uses distinct singular and plural copy for countable labels in %s",
        (language) => {
            const all = {
                ...flattenObject(resources[language].chat),
                ...flattenObject(resources[language].common),
                ...flattenObject(resources[language].activity),
            };
            for (const stem of DISTINCT_PLURAL_STEMS) {
                expect(
                    all[`${stem}_one`],
                    `${language}:${stem}_one`,
                ).not.toBe(all[`${stem}_other`]);
            }
        },
    );
});

describe("translation catalogs", () => {
    for (const namespace of NAMESPACES) {
        it(`keeps key parity for namespace "${namespace}" across all four locales`, () => {
            const base = flattenKeys(
                resources[BASE_LANGUAGE][namespace],
            ).sort();
            expect(base.length).toBeGreaterThan(0);

            for (const language of TARGET_LANGUAGES) {
                const keys = flattenKeys(resources[language][namespace]).sort();
                expect(keys, `${language}/${namespace}`).toEqual(base);
            }
            expect(TARGET_LANGUAGES).toContain("pt-BR");
        });

        it(`keeps interpolation parity for namespace "${namespace}" across all four locales`, () => {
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

        it(`has no empty values in namespace "${namespace}" across all four locales`, () => {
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

describe("WS3 conversation copy", () => {
    it.each(TARGET_LANGUAGES)(
        "contains every WS3 conversation key in %s",
        (language) => {
            const chat = flattenObject(resources[language].chat);
            for (const key of WS3_CHAT_KEYS) {
                expect(chat[key], `${language}/chat:${key}`).toBeTruthy();
            }
        },
    );

    it.each(TARGET_LANGUAGES)(
        "keeps long WS3 conversation copy within the layout guard in %s",
        (language) => {
            const chat = flattenObject(resources[language].chat);
            for (const key of WS3_LONG_COPY_KEYS) {
                expect(
                    chat[key].length,
                    `${language}/chat:${key} length`,
                ).toBeLessThanOrEqual(160);
            }

            const tChat = i18n.getFixedT(language, "chat");
            const entry = tChat("sidebar.archived.entryAriaUnread", {
                count: 12,
            });
            expect(entry).toContain("12");
            expect(entry.length).toBeLessThanOrEqual(170);
        },
    );
});
