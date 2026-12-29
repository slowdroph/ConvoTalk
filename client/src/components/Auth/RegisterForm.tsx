import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../utils/errors";
import {
    DEFAULT_LANGUAGE_LEVEL,
    GENDER_OPTIONS,
    LANGUAGE_LEVEL_OPTIONS,
    LANGUAGE_OPTIONS,
    LANGUAGE_REGIONS,
    MAX_AGE,
    MAX_LANGUAGES,
    MIN_AGE,
    getLanguageOption,
} from "@shared/profile";
import { dateOfBirthError } from "../../utils/date";
import {
    genderLabel,
    languageLevelLabel,
    languageRegionLabel,
    spokenLanguageLabel,
} from "../../i18n/catalogs";
import { useCountryOptions } from "../../hooks/useCountryOptions";
import { filterOptions } from "../../utils/options";
import CityCombobox from "../ui/CityCombobox";
import DateOfBirthInput from "../ui/DateOfBirthInput";
import OptionSearch from "../ui/OptionSearch";
import Select from "../ui/Select";
import CountryFlag from "../ui/CountryFlag";
import LanguageFlag from "../ui/LanguageFlag";
import GenderIcon from "../ui/GenderIcon";
import AuthSubmitButton from "./AuthSubmitButton";
import PasswordVisibilityToggle from "./PasswordVisibilityToggle";
import RegisterProgress from "./RegisterProgress";
import {
    authAlertErrorClasses,
    authFieldClasses,
    authLabelClasses,
    authLinkClasses,
} from "./authStyles";
import TextField from "../ui/TextField";
import LocalizedLink from "../ui/LocalizedLink";

const sharedFieldClass = `${authFieldClasses} px-3.5 py-2.5 text-sm`;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STEPS = [
    {
        titleKey: "register.steps.account.title",
        descriptionKey: "register.steps.account.description",
    },
    {
        titleKey: "register.steps.about.title",
        descriptionKey: "register.steps.about.description",
    },
    {
        titleKey: "register.steps.location.title",
        descriptionKey: "register.steps.location.description",
    },
    {
        titleKey: "register.steps.languages.title",
        descriptionKey: "register.steps.languages.description",
    },
] as const;

const STEP_PARAMS = [null, "about", "location", "languages"] as const;

interface RegisterFormProps {
    onTerminalChange?: (terminal: boolean) => void;
}

export default function RegisterForm({ onTerminalChange }: RegisterFormProps = {}) {
    const { t } = useTranslation("auth");
    const countries = useCountryOptions();
    const { register } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [gender, setGender] = useState("");
    const [birthdate, setBirthdate] = useState("");
    const [country, setCountry] = useState("");
    const [city, setCity] = useState("");
    const [languages, setLanguages] = useState<string[]>([]);
    const [languageLevels, setLanguageLevels] = useState<
        Record<string, string>
    >({});
    const [languageQuery, setLanguageQuery] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [terminal, setTerminal] = useState<{
        email: string;
        message: string;
    } | null>(null);

    const headingRef = useRef<HTMLHeadingElement>(null);
    const previousStepRef = useRef<number | null>(null);

    const availableLanguages = filterOptions(LANGUAGE_OPTIONS, languageQuery);
    const languageGroups = LANGUAGE_REGIONS.map((region) => ({
        region,
        options: availableLanguages.filter(
            (option) => option.region === region,
        ),
    })).filter((group) => group.options.length > 0);

    const clearError = () => {
        if (error) setError("");
    };

    const toggleLanguage = (id: string) => {
        clearError();
        if (languages.includes(id)) {
            setLanguages((current) =>
                current.filter((language) => language !== id),
            );
            setLanguageLevels((current) => {
                const next = { ...current };
                delete next[id];
                return next;
            });
            return;
        }
        if (languages.length >= MAX_LANGUAGES) return;
        const isFirstLanguage = languages.length === 0;
        setLanguages((current) => [...current, id]);
        setLanguageLevels((current) => ({
            ...current,
            [id]: current[id] ?? (isFirstLanguage ? "fluent" : DEFAULT_LANGUAGE_LEVEL),
        }));
    };

    const validateStep = (index: number): string | null => {
        switch (index) {
            case 0:
                if (name.trim().length < 2)
                    return t("register.validation.nameRequired");
                if (!EMAIL_PATTERN.test(email.trim()))
                    return t("register.validation.emailInvalid");
                if (password.length < 8) {
                    return t("register.validation.passwordMin");
                }
                return null;
            case 1: {
                if (!gender) return t("register.validation.genderRequired");
                const birthdateError = dateOfBirthError(birthdate, {
                    minAge: MIN_AGE,
                    maxAge: MAX_AGE,
                });
                if (birthdateError) return birthdateError;
                return null;
            }
            case 2:
                if (!country) return t("register.validation.countryRequired");
                if (!city.trim())
                    return t("register.validation.cityRequired");
                return null;
            case 3:
                if (languages.length === 0) {
                    return t("register.validation.languagesRequired");
                }
                if (!acceptedTerms) {
                    return t("register.validation.termsRequired");
                }
                return null;
            default:
                return null;
        }
    };

    const stepHref = (index: number) => {
        const stepParam = STEP_PARAMS[index];
        return stepParam ? `${location.pathname}?step=${stepParam}` : location.pathname;
    };

    const earliestIncompleteStep = (() => {
        const firstIncomplete = STEPS.findIndex(
            (_, index) => validateStep(index) !== null,
        );
        return firstIncomplete === -1 ? STEPS.length - 1 : firstIncomplete;
    })();

    const params = new URLSearchParams(location.search);
    const hasStepParam = params.has("step");
    const rawStep = params.get("step");
    let redirectTo: string | null = null;
    let renderedStep: number | null = 0;

    if (terminal) {
        if (hasStepParam) {
            redirectTo = location.pathname;
            renderedStep = null;
        }
    } else if (hasStepParam) {
        if (rawStep === "account") {
            redirectTo = location.pathname;
            renderedStep = null;
        } else if (rawStep === "about" || rawStep === "location" || rawStep === "languages") {
            const requestedStep = STEP_PARAMS.indexOf(rawStep);
            if (requestedStep > earliestIncompleteStep) {
                redirectTo = stepHref(earliestIncompleteStep);
                renderedStep = null;
            } else {
                renderedStep = requestedStep;
            }
        } else {
            redirectTo = stepHref(earliestIncompleteStep);
            renderedStep = null;
        }
    }

    const step = renderedStep ?? 0;
    const isLastStep = step === STEPS.length - 1;

    useEffect(() => {
        if (!redirectTo) return;
        navigate(redirectTo, { replace: true });
    }, [navigate, redirectTo]);

    useEffect(() => {
        if (renderedStep === null) return;
        const previousStep = previousStepRef.current;
        previousStepRef.current = renderedStep;
        if (previousStep === null || previousStep === renderedStep) return;
        headingRef.current?.focus();
    }, [renderedStep]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading || terminal) return;
        setError("");

        if (!isLastStep) {
            const stepError = validateStep(step);
            if (stepError) {
                setError(stepError);
                return;
            }
            navigate(stepHref(step + 1));
            return;
        }

        for (let index = 0; index < STEPS.length; index += 1) {
            const stepError = validateStep(index);
            if (stepError) {
                setError(stepError);
                if (index !== step) {
                    navigate(stepHref(index), { replace: true });
                }
                return;
            }
        }

        setLoading(true);

        try {
            const submittedEmail = email.trim();
            const result = await register({
                name: name.trim(),
                email: submittedEmail,
                password,
                gender,
                birthdate,
                country,
                city: city.trim(),
                languages,
                languageLevels,
            });
            if (result?.token) {
                navigate("/chat", { replace: true });
                return;
            }
            setTerminal({
                email: submittedEmail,
                message: result?.message || t("register.verifyHint"),
            });
            onTerminalChange?.(true);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("register.error")));
        } finally {
            setLoading(false);
        }
    };

    const handleBack = () => {
        if (loading || step === 0) return;
        setError("");
        navigate(-1);
    };

    if (renderedStep === null && !terminal) return null;

    if (terminal) {
        return (
            <div className="space-y-4">
                <div
                    role="status"
                    className="space-y-3 rounded-xl border border-primary-border bg-primary-soft px-4 py-4 text-sm text-primary"
                >
                    <h3 className="text-base font-semibold text-on-surface">
                        {t("register.verifyTitle")}
                    </h3>
                    <p className="text-on-surface-variant">
                        {t("register.verifyDescription")}{" "}
                        <span className="font-medium text-on-surface">
                            {terminal.email}
                        </span>
                    </p>
                    <p>{terminal.message}</p>
                </div>
                <LocalizedLink
                    to="/login"
                    replace
                    className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-primary-border bg-primary px-4 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring`}
                >
                    {t("register.goToLogin")}
                </LocalizedLink>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4" method="POST" noValidate>
            <RegisterProgress current={step + 1} total={STEPS.length} />

            {error && (
                <div role="alert" className={authAlertErrorClasses}>
                    {error}
                </div>
            )}

            <div key={step} className="min-h-42.5 animate-slideInRight">
                <div className="space-y-1">
                    <h3
                        ref={headingRef}
                        tabIndex={-1}
                        className="text-base font-semibold text-on-surface outline-none"
                    >
                        {t(STEPS[step].titleKey)}
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                        {t(STEPS[step].descriptionKey)}
                    </p>
                </div>

                <div className="mt-4 space-y-4">
                    {step === 0 && (
                        <>
                            <TextField
                                type="text"
                                name="name"
                                id="name"
                                label={t("register.fields.name")}
                                autoComplete="name"
                                placeholder={t("register.fields.namePlaceholder")}
                                value={name}
                                onChange={(e) => {
                                    setName(e.target.value);
                                    clearError();
                                }}
                                required
                                maxLength={50}
                                leadingIcon={
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        aria-hidden="true"
                                        className="h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        strokeWidth={2}
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                                        />
                                    </svg>
                                }
                            />

                            <TextField
                                type="email"
                                name="email"
                                id="register-email"
                                label={t("register.fields.email")}
                                autoComplete="email"
                                placeholder={t("register.fields.emailPlaceholder")}
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    clearError();
                                }}
                                required
                                maxLength={100}
                                leadingIcon={
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        aria-hidden="true"
                                        className="h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        strokeWidth={2}
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                                        />
                                    </svg>
                                }
                            />

                            <TextField
                                type={showPassword ? "text" : "password"}
                                name="password"
                                id="register-password"
                                label={t("register.fields.password")}
                                autoComplete="new-password"
                                placeholder={t("register.fields.passwordPlaceholder")}
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    clearError();
                                }}
                                required
                                minLength={8}
                                maxLength={128}
                                leadingIcon={
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        aria-hidden="true"
                                        className="h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        strokeWidth={2}
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                        />
                                    </svg>
                                }
                                trailing={
                                    <PasswordVisibilityToggle
                                        visible={showPassword}
                                        onToggle={() =>
                                            setShowPassword((prev) => !prev)
                                        }
                                        showLabel={t("login.showPassword")}
                                        hideLabel={t("login.hidePassword")}
                                    />
                                }
                            />
                        </>
                    )}

                    {step === 1 && (
                        <>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="register-gender"
                                        className={authLabelClasses}
                                    >
                                        {t("register.fields.gender")}
                                    </label>
                                    <Select
                                        id="register-gender"
                                        ariaLabel={t("register.fields.gender")}
                                        value={gender}
                                        onChange={(value) => {
                                            setGender(value);
                                            clearError();
                                        }}
                                        tone="auth"
                                        placeholder={t("register.fields.select")}
                                        options={[
                                            {
                                                value: "",
                                                label: t(
                                                    "register.fields.select",
                                                ),
                                            },
                                            ...GENDER_OPTIONS.map((option) => ({
                                                value: option.id,
                                                label: genderLabel(option.id),
                                                icon: (
                                                    <GenderIcon
                                                        id={option.id}
                                                    />
                                                ),
                                            })),
                                        ]}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="register-birthdate-day"
                                        className={authLabelClasses}
                                    >
                                        {t("register.fields.birthdate")}
                                    </label>
                                    <DateOfBirthInput
                                        id="register-birthdate"
                                        value={birthdate}
                                        onChange={(value) => {
                                            setBirthdate(value);
                                            clearError();
                                        }}
                                        disabled={loading}
                                        required
                                        className={sharedFieldClass}
                                    />
                                </div>
                            </div>

                            <p className="text-xs leading-relaxed text-on-surface-variant">
                                {t("register.hints.birthdatePrivacy")}
                            </p>
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="register-country"
                                        className={authLabelClasses}
                                    >
                                        {t("register.fields.country")}
                                    </label>
                                    <Select
                                        id="register-country"
                                        ariaLabel={t("register.fields.country")}
                                        value={country}
                                        onChange={(value) => {
                                            setCountry(value);
                                            clearError();
                                        }}
                                        tone="auth"
                                        placeholder={t("register.fields.select")}
                                        options={[
                                            {
                                                value: "",
                                                label: t(
                                                    "register.fields.select",
                                                ),
                                            },
                                            ...countries.map((option) => ({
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

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="register-city"
                                        className={authLabelClasses}
                                    >
                                        {t("register.fields.city")}
                                    </label>
                                    <CityCombobox
                                        id="register-city"
                                        value={city}
                                        onChange={(value) => {
                                            setCity(value);
                                            clearError();
                                        }}
                                        country={country || undefined}
                                        maxLength={80}
                                        placeholder={t("register.fields.cityPlaceholder")}
                                        className={sharedFieldClass}
                                    />
                                </div>
                            </div>

                            <p className="text-xs leading-relaxed text-on-surface-variant">
                                {t("register.hints.location")}
                            </p>
                        </>
                    )}

                    {step === 3 && (
                        <>
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-on-surface">
                                        {t("register.fields.spokenLanguages")}
                                    </span>
                                    <span className="text-xs text-on-surface-variant">
                                        {languages.length}/{MAX_LANGUAGES}
                                    </span>
                                </div>

                                <OptionSearch
                                    value={languageQuery}
                                    onChange={setLanguageQuery}
                                    placeholder={t("register.fields.languageSearchPlaceholder")}
                                    label={t("register.fields.languageSearchLabel")}
                                    className="w-full rounded-lg border border-outline bg-surface-container-lowest py-2 pl-8 pr-2.5 text-xs text-on-surface outline-none transition-colors placeholder:text-on-surface-variant focus:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                                />

                                <div className="max-h-56 space-y-3 overflow-y-auto pr-1 custom-scrollbar">
                                    {languageGroups.map((group) => (
                                        <div key={group.region}>
                                            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                                                {languageRegionLabel(group.region)}
                                            </p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {group.options.map((option) => {
                                                    const selected =
                                                        languages.includes(
                                                            option.id,
                                                        );
                                                    return (
                                                        <button
                                                            key={option.id}
                                                            type="button"
                                                            onClick={() =>
                                                                toggleLanguage(
                                                                    option.id,
                                                                )
                                                            }
                                                            aria-pressed={
                                                                selected
                                                            }
                                                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
                                                                selected
                                                                    ? "border-primary-border bg-primary-soft text-primary"
                                                                    : "border-outline bg-surface-container text-on-surface-variant hover:border-primary-border hover:text-primary"
                                                            }`}
                                                        >
                                                            <LanguageFlag
                                                                language={option.id}
                                                                fallbackEmoji={option.emoji}
                                                                className="h-3 w-4"
                                                            />
                                                            {spokenLanguageLabel(option.id)}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}

                                    {languageGroups.length === 0 && (
                                        <p className="rounded-lg border border-dashed border-outline p-2.5 text-center text-xs text-on-surface-variant">
                                            {t("register.fields.noLanguages", {
                                                query: languageQuery,
                                            })}
                                        </p>
                                    )}
                                </div>

                                {languages.length > 0 && (
                                    <div className="space-y-1.5 pt-1">
                                        <span className="text-xs text-on-surface-variant">
                                            {t("register.fields.levelsTitle")}
                                        </span>
                                        {languages.map((code) => {
                                            const option =
                                                getLanguageOption(code);
                                            if (!option) return null;
                                            return (
                                                <div
                                                    key={code}
                                                    className="flex items-center justify-between gap-2 rounded-lg border border-outline bg-surface-container px-2.5 py-1.5"
                                                >
                                                    <span className="text-xs text-on-surface">
                                                        <LanguageFlag
                                                            language={option.id}
                                                            fallbackEmoji={option.emoji}
                                                            className="h-3 w-4"
                                                        />{" "}
                                                        {spokenLanguageLabel(option.id)}
                                                    </span>
                                                    <Select
                                                        size="sm"
                                                        tone="auth"
                                                        fullWidth={false}
                                                        ariaLabel={t("register.fields.levelOf", {
                                                            language: spokenLanguageLabel(option.id),
                                                        })}
                                                        value={
                                                            languageLevels[
                                                                code
                                                            ] ??
                                                            DEFAULT_LANGUAGE_LEVEL
                                                        }
                                                        onChange={(value) => {
                                                            setLanguageLevels(
                                                                (current) => ({
                                                                    ...current,
                                                                    [code]: value,
                                                                }),
                                                            );
                                                        }}
                                                        options={LANGUAGE_LEVEL_OPTIONS.map(
                                                            (level) => ({
                                                                value: level.id,
                                                                label: languageLevelLabel(
                                                                    level.id,
                                                                ),
                                                            }),
                                                        )}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <label className="flex items-start gap-3 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    name="acceptedTerms"
                                    id="acceptedTerms"
                                    checked={acceptedTerms}
                                    onChange={(e) => {
                                        setAcceptedTerms(e.target.checked);
                                        clearError();
                                    }}
                                    className="mt-0.5 h-4 w-4 cursor-pointer rounded border-outline bg-surface-container-lowest accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                                />
                                <span className="text-xs leading-relaxed text-on-surface-variant">
                                    {t("register.terms.prefix")}{" "}
                                    <LocalizedLink
                                        to="/terms"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`${authLinkClasses} underline`}
                                    >
                                        {t("register.terms.termsLink")}
                                    </LocalizedLink>{" "}
                                    {t("register.terms.and")}{" "}
                                    <LocalizedLink
                                        to="/privacy"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`${authLinkClasses} underline`}
                                    >
                                        {t("register.terms.privacyLink")}
                                    </LocalizedLink>
                                    {t("register.terms.suffix")}
                                </span>
                            </label>
                        </>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
                {step > 0 && (
                    <button
                        type="button"
                        onClick={handleBack}
                        disabled={loading}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-outline bg-surface-container px-3.5 py-3 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                            aria-hidden="true"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M10 19l-7-7m0 0l7-7m-7 7h18"
                            />
                        </svg>
                        {t("register.back")}
                    </button>
                )}
                <div className="min-w-0 flex-1">
                    <AuthSubmitButton
                        loading={loading}
                        disabled={isLastStep && !acceptedTerms}
                        label={isLastStep ? t("register.submit") : t("register.next")}
                        loadingLabel={t("register.loading")}
                    />
                </div>
            </div>
        </form>
    );
}
