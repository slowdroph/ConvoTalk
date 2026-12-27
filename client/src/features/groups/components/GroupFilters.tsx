import { useId } from "react";
import { useTranslation } from "react-i18next";
import { INTEREST_OPTIONS } from "@shared/interests";
import type { DiscoverActivityWindow } from "../../../types";
import { interestCategoryLabel, interestLabel } from "../../../i18n/catalogs";
import DiscoverOptionPicker from "../../discover/components/DiscoverOptionPicker";
import { FOCUS_RING } from "../../discover/utils";
import {
    MAX_GROUP_FILTER_INTERESTS,
    type GroupFilterState,
} from "../utils";

const ACTIVITY_OPTIONS: Array<{
    value: DiscoverActivityWindow;
    labelKey: string;
}> = [
    { value: "24h", labelKey: "filters.activity24h" },
    { value: "7d", labelKey: "filters.activity7d" },
    { value: "30d", labelKey: "filters.activity30d" },
];

interface GroupFiltersProps {
    value: GroupFilterState;
    hasFilters: boolean;
    onChange: (patch: Partial<GroupFilterState>) => void;
    onClear: () => void;
    idPrefix?: string;
    variant?: "card" | "plain";
    showHeader?: boolean;
}

export default function GroupFilters({
    value,
    hasFilters,
    onChange,
    onClear,
    idPrefix = "groups",
    variant = "card",
    showHeader = true,
}: GroupFiltersProps) {
    const { t } = useTranslation("discover");
    const activityLabelId = useId();

    const containerClass =
        variant === "card"
            ? "flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-noir-border dark:bg-noir-surface"
            : "flex flex-col gap-5";

    const interestOptions = INTEREST_OPTIONS.map((interest) => ({
        id: interest.id,
        label: interestLabel(interest.id),
        emoji: interest.emoji,
        group: interestCategoryLabel(interest.category),
    }));

    return (
        <div className={containerClass}>
            {showHeader && (
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold tracking-wide text-slate-900 dark:text-noir-text-bright">
                        {t("filters.title")}
                    </h2>
                    <button
                        type="button"
                        onClick={onClear}
                        disabled={!hasFilters}
                        className={`-mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30 ${FOCUS_RING}`}
                    >
                        {t("filters.clear")}
                    </button>
                </div>
            )}

            <div className="flex flex-col gap-2">
                <DiscoverOptionPicker
                    label={t("filters.interests")}
                    options={interestOptions}
                    selected={value.interests}
                    max={MAX_GROUP_FILTER_INTERESTS}
                    onChange={(interests) => onChange({ interests })}
                />
            </div>

            <div
                id={`${idPrefix}-activity`}
                className="border-t border-slate-200 pt-4 dark:border-noir-border"
            >
                <h3
                    id={activityLabelId}
                    className="text-xs font-semibold text-slate-700 dark:text-noir-text-bright"
                >
                    {t("filters.activity")}
                </h3>
                <div
                    role="group"
                    aria-labelledby={activityLabelId}
                    className="mt-1.5 flex flex-wrap gap-1.5"
                >
                    {ACTIVITY_OPTIONS.map((option) => {
                        const active = value.activeWithin === option.value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                    onChange({
                                        activeWithin: active
                                            ? null
                                            : option.value,
                                    })
                                }
                                className={`inline-flex min-h-11 items-center rounded-full border px-2.5 text-[11px] transition-colors ${FOCUS_RING} ${
                                    active
                                        ? "border-emerald-600/40 bg-emerald-50 font-medium text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400"
                                        : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-noir-border dark:text-noir-text-muted dark:hover:bg-noir-surface-alt"
                                }`}
                            >
                                {t(option.labelKey)}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
