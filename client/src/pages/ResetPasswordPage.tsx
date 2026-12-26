import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AuthLayout from "../components/Auth/AuthLayout";
import AuthSubmitButton from "../components/Auth/AuthSubmitButton";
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

    return (
        <AuthLayout>
            <div className="w-full max-w-md">
                <div className="bg-[#0e150e]/95 border border-emerald-500/20 rounded-2xl p-6 shadow-2xl shadow-black/90 backdrop-blur-xl transition duration-300 hover:border-emerald-500/30 sm:p-8">
                    <div className="mb-6 text-center">
                        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-400/30">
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
                            className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
                        >
                            {t("reset.heading")}
                        </h1>
                        <p className="mt-2 text-sm text-zinc-400">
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
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 ring-1 ring-emerald-400/30">
                                <svg
                                    aria-hidden="true"
                                    className="h-8 w-8 text-emerald-400"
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

                            <p className="text-sm text-zinc-400">{message}</p>

                            <Link
                                to="/login"
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#00a84b] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-950/60 transition-colors hover:bg-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none"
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
                                    className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
                                >
                                    {message}
                                </div>
                            )}

                            <div className="space-y-2">
                                <label
                                    htmlFor="password"
                                    className="block text-xs font-semibold text-zinc-300"
                                >
                                    {t("reset.newPassword")}
                                </label>
                                <input
                                    id="password"
                                    name="password"
                                    type="password"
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
                                    aria-invalid={errorKind === "mismatch"}
                                    aria-describedby={
                                        errorKind === "mismatch"
                                            ? "reset-error"
                                            : undefined
                                    }
                                    ref={passwordRef}
                                    className="w-full rounded-xl border border-white/10 bg-[#131c13]/90 px-4 py-2.5 text-sm text-white placeholder-zinc-500 transition duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                                />
                            </div>

                            <div className="space-y-2">
                                <label
                                    htmlFor="confirmPassword"
                                    className="block text-xs font-semibold text-zinc-300"
                                >
                                    {t("reset.confirmPassword")}
                                </label>
                                <input
                                    id="confirmPassword"
                                    name="confirmPassword"
                                    type="password"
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
                                    aria-invalid={errorKind === "mismatch"}
                                    aria-describedby={
                                        errorKind === "mismatch"
                                            ? "reset-error"
                                            : undefined
                                    }
                                    className="w-full rounded-xl border border-white/10 bg-[#131c13]/90 px-4 py-2.5 text-sm text-white placeholder-zinc-500 transition duration-150 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                                />
                            </div>

                            <AuthSubmitButton
                                loading={status === "loading"}
                                label={t("reset.submit")}
                                loadingLabel={t("reset.submitting")}
                            />

                            <Link
                                to="/login"
                                className="block text-center text-sm text-zinc-400 transition-colors hover:text-zinc-200"
                            >
                                {t("reset.backToLogin")}
                            </Link>

                            <p className="text-center text-xs text-zinc-500">
                                {t("reset.securityNote")}
                            </p>
                        </form>
                    )}
                </div>
            </div>
        </AuthLayout>
    );
}