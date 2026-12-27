import { useTranslation } from "react-i18next";
import { interestLabel } from "../../../i18n/catalogs";
import { FOCUS_RING } from "../../discover/utils";
import type { GroupFilterState } from "../utils";

interface GroupActiveFiltersProps {
    filters: GroupFilterState;
    onChange: (patch: Partial<GroupFilterState>) => void;
}

export default function GroupActiveFilters({
    filters,
    onChange,
}: GroupActiveFiltersProps) {
    const { t } = useTranslation("discover");

    const activityLabels: Record<string, string> = {
        "24h": t("filters.activity24h"),
        "7d": t("filters.activity7d"),
        "30d": t("filters.activity30d"),
    };

    const chips: Array<{ key: string; label: string; remove: () => void }> = [];

    for (const id of filters.interests) {
        chips.push({
            key: `interest-${id}`,
            label: t("activeFilters.interest", { value: interestLabel(id) }),
            remove: () =>
                onChange({
                    interests: filters.interests.filter(
                        (value) => value !== id,
                    ),
                }),
        });
    }

    if (filters.activeWithin) {
        chips.push({
            key: `activity-${filters.activeWithin}`,
            label: t("activeFilters.activity", {
                value: activityLabels[filters.activeWithin],
            }),
            remove: () => onChange({ activeWithin: null }),
        });
    }

    if (chips.length === 0) return null;

    return (
        <section
            aria-label={t("activeFilters.aria")}
            className="flex flex-wrap items-center gap-1.5"
        >
            {chips.map((chip) => (
                <button
                    key={chip.key}
                    type="button"
                    onClick={chip.remove}
                    aria-label={t("activeFilters.remove", {
                        label: chip.label,
                    })}
                    className={`inline-flex min-h-11 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-[11px] text-slate-600 transition-colors hover:border-emerald-500/40 hover:text-emerald-700 dark:border-noir-border dark:bg-noir-surface dark:text-noir-text-muted dark:hover:text-emerald-400 ${FOCUS_RING}`}
                >
                    {chip.label}
                    <span aria-hidden="true">×</span>
                </button>
            ))}
        </section>
    );
}
