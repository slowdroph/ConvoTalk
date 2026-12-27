import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../hooks/useAuth";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/errors";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";

interface DeleteAccountModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function DeleteAccountModal({
    isOpen,
    onClose,
}: DeleteAccountModalProps) {
    const { t } = useTranslation("settings");
    const { logout } = useAuth();
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleDelete = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            await api.delete("/user/account", { data: { password } });
            logout();
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("deleteAccount.error")));
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        setPassword("");
        setError("");
        onClose();
    };

    return (
        <Dialog
            open={isOpen}
            title={t("deleteAccount.title")}
            description={t("deleteAccount.description")}
            tone="danger"
            maxWidth="md"
            onClose={handleClose}
            icon={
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
                        d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
                    />
                </svg>
            }
        >
            <form onSubmit={handleDelete} className="space-y-4">
                {error && (
                    <div
                        role="alert"
                        className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                            aria-hidden="true"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M12 8v4m0 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                            />
                        </svg>
                        <span>{error}</span>
                    </div>
                )}

                <div>
                    <label
                        htmlFor="delete-account-password"
                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-noir-text-bright"
                    >
                        {t("deleteAccount.password")}
                    </label>
                    <input
                        type="password"
                        name="password"
                        id="delete-account-password"
                        autoComplete="current-password"
                        placeholder={t("deleteAccount.passwordPlaceholder")}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        maxLength={128}
                        className="min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant focus:border-red-500 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                    <Button
                        variant="ghost"
                        className="whitespace-nowrap"
                        onClick={handleClose}
                    >
                        {t("deleteAccount.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        variant="danger"
                        className="font-semibold whitespace-nowrap"
                        disabled={loading}
                    >
                        {loading
                            ? t("deleteAccount.deleting")
                            : t("deleteAccount.confirm")}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
