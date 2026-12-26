import { describe, expect, it } from "vitest";
import {
    GROUP_PAGE_SIZE,
    MAX_GROUP_FILTER_INTERESTS,
    countActiveGroupFilters,
    emptyGroupFilters,
    hasActiveGroupFilters,
    parseGroupFilters,
    serializeGroupFilters,
    toPublicGroupsQuery,
} from "../../../features/groups/utils";

describe("groups utils", () => {
    it("aplica defaults em URL vazia", () => {
        expect(parseGroupFilters(new URLSearchParams())).toEqual(
            emptyGroupFilters(),
        );
    });

    it("interpreta filtros válidos e normaliza q", () => {
        const longQuery = `  ${"a".repeat(60)}  `;
        const filters = parseGroupFilters(
            new URLSearchParams(
                `q=${encodeURIComponent(longQuery)}&interests=ai,music,ai&activeWithin=7d&sort=popular`,
            ),
        );

        expect(filters.q).toBe("a".repeat(50));
        expect(filters.interests).toEqual(["ai", "music"]);
        expect(filters.activeWithin).toBe("7d");
        expect(filters.sort).toBe("popular");
    });

    it("descarta filtros inválidos, duplicados e acima do limite", () => {
        const filters = parseGroupFilters(
            new URLSearchParams(
                "interests=nope,ai,music,travel,sports,programming,technology&activeWithin=12h&sort=invalid",
            ),
        );

        expect(filters.interests).toHaveLength(MAX_GROUP_FILTER_INTERESTS);
        expect(filters.interests).not.toContain("nope");
        expect(filters.activeWithin).toBeNull();
        expect(filters.sort).toBe("active");
    });

    it("serializa apenas filtros diferentes do padrão", () => {
        expect(serializeGroupFilters(emptyGroupFilters()).toString()).toBe("");

        const params = serializeGroupFilters({
            q: "  filmes  ",
            interests: ["ai", "music"],
            activeWithin: "24h",
            sort: "name",
        });
        expect(params.get("q")).toBe("filmes");
        expect(params.get("interests")).toBe("ai,music");
        expect(params.get("activeWithin")).toBe("24h");
        expect(params.get("sort")).toBe("name");
    });

    it("monta query de paginação com filtros ativos", () => {
        const filters = {
            q: "  filmes ",
            interests: ["ai"],
            activeWithin: "30d" as const,
            sort: "new" as const,
        };

        expect(toPublicGroupsQuery(filters, 2)).toEqual({
            q: "filmes",
            interests: "ai",
            activeWithin: "30d",
            sort: "new",
            page: 2,
            limit: GROUP_PAGE_SIZE,
        });
        expect(toPublicGroupsQuery(emptyGroupFilters(), 1)).toEqual({
            sort: "active",
            page: 1,
            limit: GROUP_PAGE_SIZE,
        });
    });

    it("conta e detecta filtros ativos", () => {
        expect(countActiveGroupFilters(emptyGroupFilters())).toBe(0);
        expect(hasActiveGroupFilters(emptyGroupFilters())).toBe(false);

        const filters = {
            ...emptyGroupFilters(),
            interests: ["ai", "music"],
            activeWithin: "7d" as const,
        };
        expect(countActiveGroupFilters(filters)).toBe(3);
        expect(hasActiveGroupFilters(filters)).toBe(true);
    });
});
