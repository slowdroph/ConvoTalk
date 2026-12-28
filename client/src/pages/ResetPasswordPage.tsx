import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AuthLayout from "../components/Auth/AuthLayout";
import AuthSubmitButton from "../components/Auth/AuthSubmitButton";
import {
    authAlertErrorClasses,
    authCardClasses,
    authIconTileClasses,
    authLinkClasses,
} from "../components/Auth/authStyles";
import TextField from "../components/ui/TextField";
import { primaryActionClasses } from "../components/ui/buttonStyles";
import api from "../services/api";
import { getErrorMessage } from "../utils/errors";

type Status = "idle" | "loading" | "success" | "error";
type ErrorKind = "mismatch" | "missingToken" | "request";

export default function ResetPasswordPage() {
    const { t } = useTranslation("auth");
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [status, setStatus] = useState<Status>("idle");
    const [message, setMessage] = useState("");
    const [errorKind, setErrorKind] = useState<ErrorKind | null>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const successRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (status === "error") {
            passwordRef.current?.focus();
            return;
        }
        if (status === "success") {
            successRef.current?.focus();
        }
    }, [status]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (password !== confirmPassword) {
            setStatus("error");
            setErrorKind("mismatch");
            setMessage(t("reset.passwordsMismatch"));
            return;
        }

        if (!token) {
            setStatus("error");
            setErrorKind("missingToken");
            setMessage(t("reset.missingToken"));
            return;
        }

        setStatus("loading");
        setMessage("");
        setErrorKind(null);

        try {
            await api.post("/auth/reset-password", { token, password });
            setStatus("success");
            setMessage(t("reset.success"));
            setErrorKind(null);
        } catch (err: unknown) {
            setStatus("error");
            setErrorKind("request");
            setMessage(getErrorMessage(err, t("reset.error")));
        }
    };

    const mismatch = errorKind === "mismatch";

    return (
        <AuthLayout>
            <div className={`max-w-md ${authCardClasses}`}>
                <div className="mb-6 text-center">
                    <div
                        className={`mx-auto mb-4 h-14 w-14 ${authIconTileClasses}`}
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
                        id="reset-heading"
                        className="text-2xl font-bold tracking-tight text-on-surface sm:text-3xl"
                    >
                        {t("reset.heading")}
                    </h1>
                    <p className="mt-2 text-sm text-on-surface-variant">
                        {t("reset.instructions")}
                    </p>
                </div>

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

                        <p className="text-sm text-on-surface-variant">
                            {message}
                        </p>

                        <Link
                            to="/login"
                            className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-lg shadow-primary/20 transition-colors ${primaryActionClasses}`}
                        >
                            {t("reset.goToLogin")}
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
                        </Link>
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        aria-labelledby="reset-heading"
                        className="space-y-5"
                    >
                        {status === "error" && (
                            <div
                                id="reset-error"
                                role="alert"
                                aria-live="assertive"
                                className={authAlertErrorClasses}
                            >
                                {message}
                            </div>
                        )}

                        <TextField
                            id="password"
                            name="password"
                            type="password"
                            label={t("reset.newPassword")}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                setStatus("idle");
                                setMessage("");
                                setErrorKind(null);
                            }}
                            required
                            minLength={8}
                            maxLength={128}
                            aria-invalid={mismatch}
                            aria-describedby={
                                mismatch ? "reset-error" : undefined
                            }
                            inputRef={passwordRef}
                        />

                        <TextField
                            id="confirmPassword"
                            name="confirmPassword"
                            type="password"
                            label={t("reset.confirmPassword")}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                setStatus("idle");
                                setMessage("");
                                setErrorKind(null);
                            }}
                            required
                            minLength={8}
                            maxLength={128}
                            aria-invalid={mismatch}
                            aria-describedby={
                                mismatch ? "reset-error" : undefined
                            }
                        />

                        <AuthSubmitButton
                            loading={status === "loading"}
                            label={t("reset.submit")}
                            loadingLabel={t("reset.submitting")}
                        />

                        <Link
                            to="/login"
                            className={`flex min-h-11 items-center justify-center text-sm ${authLinkClasses}`}
                        >
                            {t("reset.backToLogin")}
                        </Link>

                        <p className="text-center text-xs text-on-surface-variant">
                            {t("reset.securityNote")}
                        </p>
                    </form>
                )}
            </div>
        </AuthLayout>
    );
}
