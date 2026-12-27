import { useEffect, useState, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AuthLayout from "../components/Auth/AuthLayout";
import {
    authCardClasses,
    authSecondaryActionClasses,
} from "../components/Auth/authStyles";
import api from "../services/api";
import { getErrorMessage } from "../utils/errors";
import { useAuth } from "../hooks/useAuth";
import { primaryActionClasses } from "../components/ui/buttonStyles";

export default function VerifyEmailPage() {
    const { t } = useTranslation("auth");
    const { user, refreshUser } = useAuth();
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token");
    const [status, setStatus] = useState<"loading" | "success" | "error">(
        token ? "loading" : "error",
    );
    const [message, setMessage] = useState(
        token ? "" : t("verify.missingToken"),
    );
    const called = useRef(false);

    useEffect(() => {
        if (!token || called.current) return;
        called.current = true;

        const verify = async () => {
            try {
                await api.get(`/auth/verify/${token}`);
                setStatus("success");
                setMessage(t("verify.successMessage"));
                void refreshUser();
            } catch (err: unknown) {
                setStatus("error");
                setMessage(getErrorMessage(err, t("verify.error")));
            }
        };

        verify();
    }, [token, t, refreshUser]);

    return (
        <AuthLayout>
            <div className={`max-w-md text-center ${authCardClasses}`}>
                <div className="space-y-4">
                    {status === "loading" && (
                        <>
                            <div
                                role="status"
                                aria-label={t("verify.loading")}
                                className="mx-auto h-16 w-16 animate-spin rounded-full border-2 border-primary border-t-transparent"
                            />
                            <h1 className="text-lg font-semibold text-on-surface">
                                {t("verify.loading")}
                            </h1>
                        </>
                    )}

                    {status === "success" && (
                        <>
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-on-primary">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    aria-hidden="true"
                                    className="h-8 w-8 text-on-primary"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M5 13l4 4L19 7"
                                    />
                                </svg>
                            </div>
                            <h1 className="text-lg font-semibold text-on-surface">
                                {t("verify.successTitle")}
                            </h1>
                            <p className="text-sm text-on-surface-variant">
                                {message}
                            </p>
                            <Link
                                to={user ? "/chat" : "/login"}
                                className={`flex w-full items-center justify-center rounded-lg py-3 text-sm font-medium transition-colors ${primaryActionClasses}`}
                            >
                                {user
                                    ? t("verify.continueToApp")
                                    : t("verify.goToLogin")}
                            </Link>
                        </>
                    )}

                    {status === "error" && (
                        <>
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-on-accent">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    aria-hidden="true"
                                    className="h-8 w-8 text-on-accent"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M6 18L18 6M6 6l12 12"
                                    />
                                </svg>
                            </div>
                            <h1 className="text-lg font-semibold text-on-surface">
                                {t("verify.errorTitle")}
                            </h1>
                            <p className="text-sm text-on-surface-variant">
                                {message}
                            </p>
                            <Link
                                to="/login"
                                className={`rounded-lg py-3 text-sm ${authSecondaryActionClasses}`}
                            >
                                {t("verify.backToLogin")}
                            </Link>
                        </>
                    )}
                </div>
            </div>
        </AuthLayout>
    );
}
