import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AuthLayout from "../components/Auth/AuthLayout";
import {
    authCardClasses,
    authSecondaryActionClasses,
} from "../components/Auth/authStyles";
import api from "../services/api";
import { getErrorMessage } from "../utils/errors";
import { primaryActionClasses } from "../components/ui/buttonStyles";

export default function ConfirmEmailChangePage() {
    const { t } = useTranslation("auth");
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token");
    const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
        token ? "idle" : "error",
    );
    const [message, setMessage] = useState(
        token ? "" : t("confirmEmailChange.missingToken"),
    );

    const handleConfirm = async () => {
        if (!token) return;
        setStatus("loading");

        try {
            await api.post("/user/confirm-email-change", {
                token,
            });
            setStatus("success");
            setMessage(t("confirmEmailChange.successMessage"));
        } catch (err: unknown) {
            setStatus("error");
            setMessage(getErrorMessage(err, t("confirmEmailChange.error")));
        }
    };

    return (
        <AuthLayout>
            <div className={`max-w-md text-center ${authCardClasses}`}>
                <div className="space-y-4">
                    {status === "loading" && (
                        <>
                            <div
                                role="status"
                                aria-label={t("confirmEmailChange.loading")}
                                className="mx-auto h-16 w-16 animate-spin rounded-full border-2 border-primary border-t-transparent"
                            />
                            <h1 className="text-lg font-semibold text-on-surface">
                                {t("confirmEmailChange.loading")}
                            </h1>
                        </>
                    )}

                    {status === "idle" && (
                        <>
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant">
                                <svg
                                    aria-hidden="true"
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="h-8 w-8"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                                    />
                                </svg>
                            </div>
                            <h1 className="text-lg font-semibold text-on-surface">
                                {t("confirmEmailChange.title")}
                            </h1>
                            <p className="text-sm text-on-surface-variant">
                                {t("confirmEmailChange.instructions")}
                            </p>
                            <button
                                type="button"
                                onClick={handleConfirm}
                                className={`flex w-full cursor-pointer items-center justify-center rounded-lg py-3 text-sm font-medium transition-colors ${primaryActionClasses}`}
                            >
                                {t("confirmEmailChange.confirm")}
                            </button>
                        </>
                    )}

                    {status === "success" && (
                        <>
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-on-primary">
                                <svg
                                    aria-hidden="true"
                                    xmlns="http://www.w3.org/2000/svg"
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
                                {t("confirmEmailChange.successTitle")}
                            </h1>
                            <p className="text-sm text-on-surface-variant">
                                {message}
                            </p>
                            <Link
                                to="/login"
                                className={`flex w-full items-center justify-center rounded-lg py-3 text-sm font-medium transition-colors ${primaryActionClasses}`}
                            >
                                {t("confirmEmailChange.goToLogin")}
                            </Link>
                        </>
                    )}

                    {status === "error" && (
                        <>
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-on-accent">
                                <svg
                                    aria-hidden="true"
                                    xmlns="http://www.w3.org/2000/svg"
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
                                {t("confirmEmailChange.errorTitle")}
                            </h1>
                            <p className="text-sm text-on-surface-variant">
                                {message}
                            </p>
                            <Link
                                to="/settings"
                                className={`rounded-lg py-3 text-sm ${authSecondaryActionClasses}`}
                            >
                                {t("confirmEmailChange.backToSettings")}
                            </Link>
                        </>
                    )}
                </div>
            </div>
        </AuthLayout>
    );
}
