import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/errors";
import Button from "../ui/Button";
import { focusRingClasses } from "../ui/buttonStyles";
import { fieldBaseClasses, fieldLabelClasses } from "../ui/fieldStyles";

export default function ProfileForm() {
    const { t } = useTranslation("settings");
    const { user, updateUser } = useAuth();
    const [name, setName] = useState(user?.name || "");
    const [email, setEmail] = useState(user?.email || "");
    const [currentPassword, setCurrentPassword] = useState("");
    const [success, setSuccess] = useState("");
    const [error, setError] = useState("");
    const [profileLoading, setProfileLoading] = useState(false);

    const canEditName = Boolean(user?.verified);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setSuccess("");
        setProfileLoading(true);

        const emailChanged =
            email.toLowerCase() !== (user?.email || "").toLowerCase();

        try {
            const { data } = await api.put("/user/profile", {
                name,
                email,
                currentPassword: emailChanged ? currentPassword : "",
            });
            updateUser(data);
            if (emailChanged) {
                setCurrentPassword("");
                if (data.pendingEmail) {
                    setSuccess(
                        t("profile.emailChangeSuccess", {
                            email: data.pendingEmail,
                        }),
                    );
                    setEmail(user?.email || "");
                } else {
                    setSuccess(
                        t("profile.emailChangeVerify", {
                            email: data.email || email,
                        }),
                    );
                    setEmail(data.email || email);
                }
            } else {
                setSuccess(t("profile.success"));
            }
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("profile.error")));
        } finally {
            setProfileLoading(false);
        }
    };

    const emailChanged =
        email.toLowerCase() !== (user?.email || "").toLowerCase();

    return (
        <div className="space-y-6">

            {user?.emailPending && user.pendingEmail && (
                <div className="bg-warning-surface border border-warning-border text-warning px-4 py-3 rounded-xl text-xs flex items-start gap-2">
                    <svg className="w-4 h-4 shrink-0 mt-0.5 text-warning" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span>
                        {t("profile.pendingPrefix")}{" "}
                        <strong className="text-warning">{user.pendingEmail}</strong>
                        {t("profile.pendingSuffix")}
                    </span>
                </div>
            )}

            {success && (
                <div role="alert" className="bg-success-surface border border-success-border text-success px-4 py-2.5 rounded-xl text-xs flex items-center gap-2">
                    <svg className="w-4 h-4 shrink-0 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{success}</span>
                </div>
            )}

            {error && (
                <div role="alert" className="bg-error-surface border border-error-border text-error px-4 py-2.5 rounded-xl text-xs flex items-center gap-2">
                    <svg className="w-4 h-4 shrink-0 text-error" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{error}</span>
                </div>
            )}

            <section className="max-w-2xl rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3">
                <h3 className="text-sm font-semibold text-on-surface">
                    {t("profile.editPublicProfileTitle")}
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                    {t("profile.editPublicProfileDescription")}
                </p>
                <Link
                    to="/profile/edit"
                    className={`mt-2.5 inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high ${focusRingClasses}`}
                >
                    {t("profile.editPublicProfileAction")}
                </Link>
            </section>

            <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
                <div>
                    <label
                        htmlFor="input-nome"
                        className={`${fieldLabelClasses} mb-1.5`}
                    >
                        {t("profile.name")}
                    </label>
                    <input
                        type="text"
                        id="input-nome"
                        name="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        maxLength={50}
                        disabled={!canEditName}
                        className={fieldBaseClasses}
                    />
                    {!canEditName && (
                        <p className="mt-1.5 text-xs text-on-surface-variant">
                            {t("profile.nameLocked")}
                        </p>
                    )}
                </div>

                <div>
                    <div className="flex items-center justify-between mb-1.5">
                        <label
                            htmlFor="input-email"
                            className={fieldLabelClasses}
                        >
                            {t("profile.email")}
                        </label>
                        {user?.verified ? (
                            <span className="text-xs text-success font-medium flex items-center gap-1">
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                                {t("profile.verified")}
                            </span>
                        ) : (
                            <span className="text-xs text-warning font-medium">
                                {t("profile.unverified")}
                            </span>
                        )}
                    </div>
                    <input
                        type="email"
                        id="input-email"
                        name="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        maxLength={100}
                        className={fieldBaseClasses}
                    />
                </div>

                {emailChanged && (
                    <div className="p-3.5 rounded-xl border border-outline-variant bg-surface-container-high space-y-2">
                        <label
                            htmlFor="currentPassword"
                            className={fieldLabelClasses}
                        >
                            {t("profile.currentPassword")}
                        </label>
                        <input
                            type="password"
                            name="currentPassword"
                            id="currentPassword"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            required
                            autoComplete="current-password"
                            placeholder={t("profile.currentPasswordPlaceholder")}
                            className={fieldBaseClasses}
                        />
                        <p className="text-xs text-on-surface-variant">
                            {t("profile.emailHint")}
                        </p>
                    </div>
                )}

                <div className="pt-1">
                    <Button type="submit" variant="primary" loading={profileLoading}>
                        {profileLoading ? t("profile.saving") : t("profile.save")}
                    </Button>
                </div>
            </form>
        </div>
    );
}
