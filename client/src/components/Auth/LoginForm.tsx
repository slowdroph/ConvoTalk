import { useState } from "react";
import LocalizedLink from "../ui/LocalizedLink";
import TextField from "../ui/TextField";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../hooks/useAuth";
import { getErrorMessage } from "../../utils/errors";
import AuthSubmitButton from "./AuthSubmitButton";
import PasswordVisibilityToggle from "./PasswordVisibilityToggle";
import { authAlertErrorClasses, authLinkClasses } from "./authStyles";

export default function LoginForm() {
    const { t } = useTranslation("auth");
    const { login } = useAuth();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            await login(email, password);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("login.error")));
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4" method="POST">
            {error && (
                <div role="alert" className={authAlertErrorClasses}>
                    {error}
                </div>
            )}

            <TextField
                type="email"
                name="email"
                id="email"
                label={t("login.email")}
                autoComplete="email"
                placeholder={t("login.emailPlaceholder")}
                value={email}
                onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                }}
                required
                maxLength={100}
                leadingIcon={
                    <svg
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path
                            d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                }
            />

            <div className="space-y-1.5">
                <TextField
                    type={showPassword ? "text" : "password"}
                    name="password"
                    id="password"
                    label={t("login.password")}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => {
                        setPassword(e.target.value);
                        setError("");
                    }}
                    required
                    maxLength={128}
                    leadingIcon={
                        <svg
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path
                                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                    }
                    trailing={
                        <PasswordVisibilityToggle
                            visible={showPassword}
                            onToggle={() => setShowPassword((prev) => !prev)}
                            showLabel={t("login.showPassword")}
                            hideLabel={t("login.hidePassword")}
                        />
                    }
                />
            </div>

            <div className="flex items-center justify-end pt-1">
                <LocalizedLink
                    to="/forgot-password"
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs ${authLinkClasses}`}
                >
                    {t("login.forgotPassword")}
                </LocalizedLink>
            </div>

            <div className="pt-2">
                <AuthSubmitButton
                    loading={loading}
                    label={t("login.submit")}
                    loadingLabel={t("login.submitting")}
                />
            </div>
        </form>
    );
}
