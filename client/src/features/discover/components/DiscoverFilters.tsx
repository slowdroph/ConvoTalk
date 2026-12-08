import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    INTEREST_OPTIONS,
} from "@shared/interests";
import { LANGUAGE_OPTIONS } from "@shared/profile";
import type { DiscoverActivityWindow } from "../../../types";
import {
    countryName,
    countryOptions,
    interestCategoryLabel,
    interestLabel,
    languageRegionLabel,
    spokenLanguageLabel,
} from "../../../i18n/catalogs";
import CityCombobox from "../../../components/ui/CityCombobox";
import Select from "../../../components/ui/Select";
import CountryFlag from "../../../components/ui/CountryFlag";
import DiscoverOptionPicker from "./DiscoverOptionPicker";
import {
    FOCUS_RING,
    MAX_DISCOVER_FILTERS,
    type DiscoverFilterState,
} from "../utils";

const ACTIVITY_OPTIONS: Array<{
    value: DiscoverActivityWindow;
    labelKey: string;
}> = [
    { value: "24h", labelKey: "filters.activity24h" },
    { value: "7d", labelKey: "filters.activity7d" },
    { value: "30d", labelKey: "filters.activity30d" },
];

const CITY_CLASS =
    "w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-noir-border dark:bg-noir-surface dark:text-noir-text-bright dark:placeholder:text-noir-text-muted";

interface DiscoverFiltersProps {
    value: DiscoverFilterState;
    hasFilters: boolean;
    onChange: (patch: Partial<DiscoverFilterState>) => void;
    onClear: () => void;
    idPrefix?: string;
    variant?: "card" | "plain";
    showHeader?: boolean;
}

export default function DiscoverFilters({
    value,
    hasFilters,
    onChange,
    onClear,
    idPrefix = "discover",
    variant = "card",
    showHeader = true,
}: DiscoverFiltersProps) {
    const { t } = useTranslation("discover");
    const countryId = `${idPrefix}-country`;
    const cityId = `${idPrefix}-city`;
    const activityLabelId = useId();
    const [cityDraft, setCityDraft] = useState(value.city);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCityDraft(value.city);
    }, [value.city]);

    useEffect(() => {
        if (cityDraft === value.city) return;

        const timer = window.setTimeout(() => onChange({ city: cityDraft }), 500);
        return () => window.clearTimeout(timer);
    }, [cityDraft, value.city, onChange]);
    const containerClass =
        variant === "card"
            ? "flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-noir-border dark:bg-noir-surface"
            : "flex flex-col gap-5";

    const languageOptions = LANGUAGE_OPTIONS.map((language) => ({
        id: language.id,
        label: spokenLanguageLabel(language.id),
        emoji: language.emoji,
        group: languageRegionLabel(language.region),
    }));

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
                        className={`-mr-2 inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30 ${FOCUS_RING}`}
                    >
                        {t("filters.clear")}
                    </button>
                </div>
            )}

            <div className="flex flex-col gap-1.5">
                <label
                    htmlFor={countryId}
                    className="text-xs font-semibold text-slate-700 dark:text-noir-text-bright"
                >
                    {t("filters.country")}
                </label>
                <Select
                    id={countryId}
                    ariaLabel={t("filters.country")}
                    value={value.country}
                    onChange={(country) =>
                        onChange({ country, city: "" })
                    }
                    placeholder={t("filters.allCountries")}
                    options={[
                        {
                            value: "",
                            label: t("filters.allCountries"),
                        },
                        ...countryOptions().map((country) => ({
                            value: country.code,
                            label: country.name,
                            icon: (
                                <CountryFlag
                                    country={country.code}
                                    name={country.name}
                                    className="h-3 w-4"
                                />
                            ),
                        })),
                    ]}
                />
            </div>

            <div className="flex flex-col gap-1.5">
                <label
                    htmlFor={cityId}
                    className="text-xs font-semibold text-slate-700 dark:text-noir-text-bright"
                >
                    {t("filters.city")}
                </label>
                <CityCombobox
                    id={cityId}
                    value={cityDraft}
                    onChange={setCityDraft}
                    country={value.country || null}
                    placeholder={t("filters.cityPlaceholder")}
                    disabled={!value.country}
                    className={CITY_CLASS}
                />
                {!value.country && (
                    <p className="text-[11px] text-slate-500 dark:text-noir-text-muted">
                        {t("filters.cityNeedsCountry")}
                    </p>
                )}
                {value.country && (
                    <p className="text-[11px] text-slate-500 dark:text-noir-text-muted">
                        {countryName(value.country)}
                    </p>
                )}
            </div>

            <div className="flex flex-col gap-4 border-t border-slate-200 pt-4 dark:border-noir-border">
                <DiscoverOptionPicker
                    label={t("filters.languages")}
                    options={languageOptions}
                    selected={value.languages}
                    max={MAX_DISCOVER_FILTERS}
                    onChange={(languages) => onChange({ languages })}
                />

                <DiscoverOptionPicker
                    label={t("filters.interests")}
                    options={interestOptions}
                    selected={value.interests}
                    max={MAX_DISCOVER_FILTERS}
                    onChange={(interests) => onChange({ interests })}
                />
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-noir-border">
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
                                className={`inline-flex min-h-8 items-center rounded-full border px-2.5 text-[11px] transition-colors ${FOCUS_RING} ${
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
