import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import {
    formatDateTime,
    formatMemberSince,
    formatSidebarTime,
    formatTimeAgo,
} from "../../utils/format";
import { formatLastSeen } from "../../utils/formatLastSeen";
import { getErrorMessage } from "../../utils/errors";

const NOW = new Date(2026, 5, 15, 12, 0, 0);

function localIso(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute = 0,
) {
    return new Date(year, month - 1, day, hour, minute).toISOString();
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
});

afterEach(() => {
    vi.useRealTimers();
});

describe("formatação de datas", () => {
    it("delega os formatos relativos e absolutos", () => {
        expect(formatTimeAgo(localIso(2026, 6, 15, 11, 55))).toBeTruthy();
        expect(formatDateTime(localIso(2026, 6, 15, 12, 30))).toContain(
            "12:30",
        );
        expect(formatMemberSince("2024-03-01T00:00:00.000Z")).toContain("2024");
    });

    it("formata horário do dia, ontem, dias da semana e datas antigas", () => {
        expect(formatSidebarTime(localIso(2026, 6, 15, 15, 0))).toContain(
            "15:00",
        );
        expect(formatSidebarTime(localIso(2026, 6, 15, 10, 0))).toContain(
            "10:00",
        );
        expect(formatSidebarTime(localIso(2026, 6, 14, 20, 0))).toBe(
            i18n.t("time.yesterday"),
        );

        const weekday = formatSidebarTime(localIso(2026, 6, 11, 12));
        expect(weekday).toBeTruthy();
        expect(weekday).not.toContain("2026");

        const older = formatSidebarTime(localIso(2026, 4, 2, 12));
        expect(older).toMatch(/\d{2}\/\d{2}/);
    });
});

describe("formatLastSeen", () => {
    it("trata ausência de último acesso", () => {
        expect(formatLastSeen(null)).toBe(i18n.t("profile:lastSeen.unknown"));
    });

    it("formata versão curta por faixas de tempo", () => {
        expect(
            formatLastSeen(new Date(NOW.getTime() - 30_000).toISOString(), {
                short: true,
            }),
        ).toBe(i18n.t("profile:lastSeenShort.now"));
        expect(
            formatLastSeen(new Date(NOW.getTime() - 5 * 60_000).toISOString(), {
                short: true,
            }),
        ).toBe(i18n.t("profile:lastSeenShort.minutes", { count: 5 }));
        expect(
            formatLastSeen(
                new Date(NOW.getTime() - 2 * 3_600_000).toISOString(),
                { short: true },
            ),
        ).toBe(i18n.t("profile:lastSeenShort.hours", { count: 2 }));
        expect(
            formatLastSeen(
                new Date(NOW.getTime() - 26 * 3_600_000).toISOString(),
                { short: true },
            ),
        ).toBe(i18n.t("profile:lastSeenShort.yesterday"));
        expect(
            formatLastSeen("2025-01-02T08:00:00.000Z", { short: true }),
        ).toContain("2025");
    });

    it("formata versão detalhada e usa rótulo customizado", () => {
        expect(
            formatLastSeen(new Date(NOW.getTime() - 15_000).toISOString()),
        ).toBe(i18n.t("profile:lastSeen.now"));
        expect(
            formatLastSeen(new Date(NOW.getTime() - 10 * 60_000).toISOString()),
        ).toBe(i18n.t("profile:lastSeen.minutes", { count: 10 }));
        expect(
            formatLastSeen(
                new Date(NOW.getTime() - 4 * 3_600_000).toISOString(),
            ),
        ).toBe(i18n.t("profile:lastSeen.hours", { count: 4 }));
        expect(
            formatLastSeen(
                new Date(NOW.getTime() - 30 * 3_600_000).toISOString(),
            ),
        ).toBe(i18n.t("profile:lastSeen.yesterday"));

        const dateLabel = vi.fn(() => "rótulo customizado");
        expect(
            formatLastSeen(
                new Date(NOW.getTime() - 5 * 86_400_000).toISOString(),
                { dateLabel },
            ),
        ).toBe("rótulo customizado");
        expect(dateLabel).toHaveBeenCalledTimes(1);
        expect(formatLastSeen("2025-02-03T10:00:00.000Z")).toContain("2025");
    });
});

describe("getErrorMessage", () => {
    it("traduz códigos de erro conhecidos e usa mensagens de fallback", () => {
        expect(
            getErrorMessage(
                {
                    response: {
                        data: { error: { code: "NETWORK_ERROR", message: "x" } },
                    },
                },
                "fallback",
            ),
        ).toBe(i18n.t("errors:NETWORK_ERROR"));

        expect(
            getErrorMessage(
                {
                    response: {
                        data: { error: { code: "UNKNOWN_CODE", message: "Erro" } },
                    },
                },
                "fallback",
            ),
        ).toBe("Erro");

        expect(
            getErrorMessage(
                { response: { data: { message: "Mensagem da API" } } },
                "fallback",
            ),
        ).toBe("Mensagem da API");
        expect(
            getErrorMessage({ response: { data: {} } }, "fallback"),
        ).toBe("fallback");
    });

    it("trata erro de rede, Error comum e valores primitivos", () => {
        expect(getErrorMessage({ isAxiosError: true }, "fallback")).toBe(
            i18n.t("errors:NETWORK_ERROR"),
        );
        expect(getErrorMessage(new Error("falhou"), "fallback")).toBe("falhou");
        expect(getErrorMessage("texto", "fallback")).toBe("fallback");
        expect(getErrorMessage(null, "fallback")).toBe("fallback");
        expect(getErrorMessage(undefined, "fallback")).toBe("fallback");
    });
});
