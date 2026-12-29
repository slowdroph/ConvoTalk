import { useEffect, useMemo, useRef, useState } from "react";
import { primaryActionClasses } from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import { GENDER_OPTIONS, MIN_AGE, MAX_AGE } from "@shared/profile";
import type { PublicProfile } from "../../../types";
import { dateOfBirthError } from "../../../utils/date";
import { countryName, countryOptions, genderLabel } from "../../../i18n/catalogs";
import { getLocale } from "../../../i18n/formatters";
import CityCombobox from "../../../components/ui/CityCombobox";
import DateOfBirthInput from "../../../components/ui/DateOfBirthInput";
import Select from "../../../components/ui/Select";
import CountryFlag from "../../../components/ui/CountryFlag";
import GenderIcon from "../../../components/ui/GenderIcon";
import type { ProfileSectionEditor } from "../hooks/useProfileSectionEditor";
import InlineEditButton from "./inline/InlineEditButton";

const fieldClass =
    "min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface outline-none transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

const labelClass =
    "mb-1 block text-xs font-medium text-on-surface-variant ";

interface ProfileDetailsEditorProps {
    profile: PublicProfile;
    editor?: ProfileSectionEditor;
}

function DetailsForm({
    profile,
    editor,
}: {
    profile: PublicProfile;
    editor: ProfileSectionEditor;
}) {
    const { t, i18n } = useTranslation("profile");
    const sortedCountries = useMemo(
        () =>
            countryOptions()
                .slice()
                .sort((a, b) =>
                    a.name.localeCompare(b.name, getLocale(i18n.language)),
                ),
        [i18n.language],
    );
    const [gender, setGender] = useState(profile.gender ?? "");
    const [birthdate, setBirthdate] = useState(
        (profile.birthdate ?? "").slice(0, 10),
    );
    const [country, setCountry] = useState(profile.country ?? "");
    const [city, setCity] = useState(profile.city ?? "");
    const [localError, setLocalError] = useState<string | null>(null);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();

        if (birthdate) {
            const error = dateOfBirthError(birthdate, {
                minAge: MIN_AGE,
                maxAge: MAX_AGE,
            });
            if (error) {
                setLocalError(error);
                return;
            }
        }

        setLocalError(null);
        await editor.save({
            gender: gender || undefined,
            birthdate: birthdate || null,
            country: country || null,
            city: city.trim() || null,
        });
    };

    return (
        <form
            onSubmit={(event) => void handleSubmit(event)}
            className="mt-2 space-y-2 rounded-xl border border-outline-variant bg-surface-container-low p-2.5  "
        >
            <div className="grid grid-cols-2 gap-2">
                <div>
                    <label htmlFor="details-gender" className={labelClass}>
                        {t("details.gender")}
                    </label>
                    <Select
                        id="details-gender"
                        ariaLabel={t("details.gender")}
                        value={gender}
                        onChange={setGender}
                        disabled={editor.saving}
                        placeholder={t("details.unspecified")}
                        options={[
                            {
                                value: "",
                                label: t("details.unspecified"),
                            },
                            ...GENDER_OPTIONS.map((option) => ({
                                value: option.id,
                                label: genderLabel(option.id),
                                icon: <GenderIcon id={option.id} />,
                            })),
                        ]}
                    />
                </div>
                <div>
                    <label
                        htmlFor="details-birthdate-day"
                        className={labelClass}
                    >
                        {t("details.birthdate")}
                    </label>
                    <DateOfBirthInput
                        id="details-birthdate"
                        value={birthdate}
                        onChange={(value) => {
                            setBirthdate(value);
                            setLocalError(null);
                        }}
                        disabled={editor.saving}
                        error={localError}
                        className={fieldClass}
                    />
                </div>
            </div>

            <div>
                <label htmlFor="details-country" className={labelClass}>
                    {t("details.country")}
                </label>
                <Select
                    id="details-country"
                    ariaLabel={t("details.country")}
                    value={country}
                    onChange={setCountry}
                    disabled={editor.saving}
                    placeholder={t("details.unspecified")}
                    options={[
                        { value: "", label: t("details.unspecified") },
                        ...sortedCountries.map((option) => ({
                            value: option.code,
                            label: option.name,
                            icon: (
                                <CountryFlag
                                    country={option.code}
                                    name={option.name}
                                    className="h-3 w-4"
                                />
                            ),
                        })),
                    ]}
                />
            </div>

            <div>
                <label htmlFor="details-city" className={labelClass}>
                    {t("details.city")}
                </label>
                <CityCombobox
                    id="details-city"
                    value={city}
                    onChange={setCity}
                    country={country || undefined}
                    maxLength={80}
                    placeholder={t("details.cityPlaceholder")}
                    className={fieldClass}
                    disabled={editor.saving}
                />
            </div>

            {editor.error && (
                <p
                    role="alert"
                    className="rounded-lg border border-error-border bg-error-surface px-2.5 py-1.5 text-xs text-error "
                >
                    {editor.error}
                </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                    type="button"
                    onClick={editor.cancel}
                    disabled={editor.saving}
                    className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:opacity-50   "
                >
                    {t("details.cancel")}
                </button>
                <button
                    type="submit"
                    disabled={editor.saving}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                >
                    {editor.saving && (
                        <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    )}
                    {t("details.save")}
                </button>
            </div>
        </form>
    );
}

export default function ProfileDetailsEditor({
    profile,
    editor,
}: ProfileDetailsEditorProps) {
    const { t } = useTranslation("profile");
    const triggerRef = useRef<HTMLButtonElement>(null);
    const wasEditing = useRef(false);
    const editing = Boolean(editor?.canEdit && editor.isEditing("details"));
    const country = profile.country
        ? countryName(profile.country, profile.country)
        : "";
    const location = [profile.city, country].filter(Boolean).join(", ");
    const gender = profile.gender ? genderLabel(profile.gender) : undefined;

    useEffect(() => {
        if (editing) {
            wasEditing.current = true;
            return;
        }
        if (wasEditing.current) {
            wasEditing.current = false;
            triggerRef.current?.focus();
        }
    }, [editing]);

    if (editing && editor) {
        return <DetailsForm profile={profile} editor={editor} />;
    }

    if (!location && !gender && !editor?.canEdit) return null;

    return (
        <div className="space-y-1">
            {location && (
                <p className="flex items-center gap-1.5 text-xs text-on-surface-variant ">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-3.5 w-3.5 shrink-0 text-primary "
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                        />
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                    </svg>
                    {location}
                </p>
            )}

            {gender && (
                <p className="flex items-center gap-1.5 text-xs text-on-surface-variant ">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-3.5 w-3.5 shrink-0 text-on-surface-variant "
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        />
                    </svg>
                    {gender}
                </p>
            )}

            {editor?.canEdit && (
                <InlineEditButton
                    ref={triggerRef}
                    label={t("details.editLabel")}
                    expanded={editing}
                    disabled={
                        editor.saving ||
                        Boolean(editor.active && editor.active !== "details")
                    }
                    onClick={() => editor.start("details")}
                />
            )}
        </div>
    );
}
