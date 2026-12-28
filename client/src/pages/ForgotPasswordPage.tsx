import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import AuthLayout from "../components/Auth/AuthLayout";
import AuthSubmitButton from "../components/Auth/AuthSubmitButton";
import {
    authAlertErrorClasses,
    authCardClasses,
    authChipClasses,
    authIconTileClasses,
    authLinkClasses,
} from "../components/Auth/authStyles";
import LocalizedLink from "../components/ui/LocalizedLink";
import TextField from "../components/ui/TextField";
import { primaryActionClasses } from "../components/ui/buttonStyles";
import SEO from "../components/SEO";
import api from "../services/api";
import { getErrorMessage } from "../utils/errors";

type Status = "idle" | "loading" | "success" | "error";

const checkItems = ["checkSecure", "checkExpiry", "checkPrivacy"] as const;

export default function ForgotPasswordPage() {
    const { t } = useTranslation("auth");
    const [email, setEmail] = useState("");
    const [status, setStatus] = useState<Status>("idle");
    const [message, setMessage] = useState("");
    const emailRef = useRef<HTMLInputElement>(null);
    const successRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (status === "error") {
            emailRef.current?.focus();
            return;
        }
        if (status === "success") {
            successRef.current?.focus();
        }
    }, [status]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (status === "loading") return;

        setStatus("loading");
        setMessage("");

        try {
            await api.post("/auth/forgot-password", { email });
            setStatus("success");
            setMessage(t("forgot.success"));
        } catch (err: unknown) {
            setStatus("error");
            setMessage(getErrorMessage(err, t("forgot.error")));
        }
    };

    const handleEditEmail = () => {
        setStatus("idle");
        setMessage("");
        window.setTimeout(() => emailRef.current?.focus(), 0);
    };

    return (
        <>
            <SEO
                title={t("forgot.title")}
                description={t("forgot.description")}
                canonical="/forgot-password"
                noindex
            />
            <AuthLayout>
                <div className="grid w-full max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
                    <section
                        aria-labelledby="forgot-heading"
                        className="flex flex-col items-center text-center lg:col-span-7 lg:items-start lg:text-left"
                    >
                        <div
                            className={`mb-6 h-14 w-14 lg:mb-8 ${authIconTileClasses}`}
                        >
                            <svg
                                aria-hidden="true"
                                className="h-7 w-7"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={1.8}
                            >
                                <rect
                                    x="3"
                                    y="11"
                                    width="18"
                                    height="11"
                                    rx="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                                <path
                                    d="M7 11V8a5 5 0 0110 0v3"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                                <path d="M12 16v1.5" strokeLinecap="round" />
                            </svg>
                        </div>

                        <h1
                            id="forgot-heading"
                            className="max-w-xl text-3xl font-extrabold tracking-tight text-on-surface sm:text-4xl lg:text-5xl"
                        >
                            {t("forgot.heading")}
                        </h1>

                        <p className="mt-4 max-w-lg text-base leading-relaxed text-on-surface-variant sm:text-lg">
                            {t("forgot.intro")}
                        </p>

                        <ul className="mt-8 hidden flex-wrap items-center justify-center gap-3 lg:flex lg:justify-start">
                            {checkItems.map((key) => (
                                <li key={key} className={authChipClasses}>
                                    <svg
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 shrink-0"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        strokeWidth={2.4}
                                    >
                                        <path
                                            d="M5 13l4 4L19 7"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                    {t(`forgot.${key}`)}
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section
                        aria-labelledby="forgot-card-title"
                        className="flex w-full justify-center lg:col-span-5"
                    >
                        <div className={`max-w-md ${authCardClasses}`}>
                            {status === "success" ? (
                                <div
                                    ref={successRef}
                                    tabIndex={-1}
                                    role="status"
                                    aria-live="polite"
                                    className="space-y-5 text-center focus:outline-none"
                                >
                                    <div
                                        className={`mx-auto h-16 w-16 rounded-full ${authIconTileClasses}`}
                                    >
                                        <svg
                                            aria-hidden="true"
                                            className="h-8 w-8"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            strokeWidth={2.4}
                                        >
                                            <path
                                                d="M5 13l4 4L19 7"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            />
                                        </svg>
                                    </div>

                                    <div className="space-y-2">
                                        <h2
                                            id="forgot-card-title"
                                            className="text-2xl font-bold tracking-tight text-on-surface"
                                        >
                                            {t("forgot.title")}
                                        </h2>
                                        <p className="text-sm text-on-surface-variant">
                                            {message}
                                        </p>
                                    </div>

                                    <LocalizedLink
                                        to="/login"
                                        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg shadow-primary/20 transition-colors ${primaryActionClasses}`}
                                    >
                                        {t("forgot.backToLogin")}
                                        <svg
                                            aria-hidden="true"
                                            className="h-4 w-4"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            strokeWidth={2.5}
                                        >
                                            <path
                                                d="M14 5l7 7m0 0l-7 7m7-7H3"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            />
                                        </svg>
                                    </LocalizedLink>

                                    <button
                                        type="button"
                                        onClick={handleEditEmail}
                                        className="rounded-lg px-4 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                                    >
                                        {t("forgot.editEmail")}
                                    </button>
                                </div>
                            ) : (
                                <form
                                    onSubmit={handleSubmit}
                                    aria-labelledby="forgot-card-title"
                                    className="space-y-5"
                                >
                                    <div className="space-y-1.5">
                                        <h2
                                            id="forgot-card-title"
                                            className="text-2xl font-bold tracking-tight text-on-surface"
                                        >
                                            {t("forgot.title")}
                                        </h2>
                                        <p className="text-sm text-on-surface-variant">
                                            {t("forgot.instructions")}
                                        </p>
                                    </div>

                                    {status === "error" && (
                                        <div
                                            id="forgot-error"
                                            role="alert"
                                            aria-live="assertive"
                                            className={authAlertErrorClasses}
                                        >
                                            {message}
                                        </div>
                                    )}

                                    <TextField
                                        id="email"
                                        name="email"
                                        type="email"
                                        label={t("forgot.emailLabel")}
                                        autoComplete="email"
                                        placeholder={t("forgot.emailPlaceholder")}
                                        value={email}
                                        onChange={(e) => {
                                            setEmail(e.target.value);
                                            setStatus("idle");
                                            setMessage("");
                                        }}
                                        required
                                        maxLength={100}
                                        aria-invalid={status === "error"}
                                        aria-describedby={
                                            status === "error"
                                                ? "forgot-error"
                                                : undefined
                                        }
                                        inputRef={emailRef}
                                        leadingIcon={
                                            <svg
                                                aria-hidden="true"
                                                className="h-4 w-4"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                                strokeWidth={2}
                                            >
                                                <rect
                                                    x="3"
                                                    y="5"
                                                    width="18"
                                                    height="14"
                                                    rx="2"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                />
                                                <path
                                                    d="M3 7l9 6 9-6"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                />
                                            </svg>
                                        }
                                    />

                                    <AuthSubmitButton
                                        loading={status === "loading"}
                                        label={t("forgot.submit")}
                                        loadingLabel={t("forgot.submitting")}
                                    />

                                    <LocalizedLink
                                        to="/login"
                                        className={`flex min-h-11 items-center justify-center text-sm ${authLinkClasses}`}
                                    >
                                        {t("forgot.backToLogin")}
                                    </LocalizedLink>

                                    <p className="text-center text-xs text-on-surface-variant">
                                        {t("forgot.securityNote")}
                                    </p>
                                </form>
                            )}
                        </div>
                    </section>
                </div>
            </AuthLayout>
        </>
    );
}
