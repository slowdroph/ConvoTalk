import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/errors";
import { useToast } from "../../contexts/ToastContext";
import Avatar from "../ui/Avatar";

interface BlockedUser {
    _id: string;
    name: string;
    publicId: string;
    avatar?: string;
    status?: string;
}

export default function BlockedUsers() {
    const { t } = useTranslation("settings");
    const [users, setUsers] = useState<BlockedUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const { showToast } = useToast();

    const load = useCallback(() => {
        api.get("/user/blocked")
            .then(({ data }) => {
                setUsers(data.blockedUsers ?? []);
                setError(null);
            })
            .catch((err) => {
                setError(
                    getErrorMessage(err, t("blocked.loadError")),
                );
            })
            .finally(() => setLoading(false));
    }, [t]);

    useEffect(() => {
        load();
    }, [load]);

    const handleUnblock = async (id: string) => {
        try {
            await api.delete(`/user/${id}/block`);
            setUsers((prev) => prev.filter((u) => u._id !== id));
            showToast({ type: "info", message: t("blocked.unblocked") });
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("blocked.unblockError")),
            });
        }
    };

    return (
        <div className="space-y-5">

            {loading ? (
                <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 border-2 border-primary-border border-t-transparent rounded-full animate-spin" />
                </div>
            ) : error ? (
                <div
                    role="alert"
                    className="bg-error-surface border border-error-border text-error px-4 py-2.5 rounded-xl text-xs flex items-center gap-2"
                >
                    <svg
                        className="w-4 h-4 shrink-0 text-error"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                    </svg>
                    <span>{error}</span>
                </div>
            ) : users.length === 0 ? (
                <div className="py-8 text-center rounded-xl border border-dashed border-outline-variant bg-surface-container-high/30">
                    <div className="w-10 h-10 mx-auto rounded-full bg-surface-container-high/60 flex items-center justify-center text-on-surface-variant mb-2">
                        <svg
                            className="w-5 h-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.8}
                                d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                            />
                        </svg>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                        {t("blocked.empty")}
                    </p>
                </div>
            ) : (
                <ul className="space-y-2.5">
                    {users.map((user) => (
                        <li
                            key={user._id}
                            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-outline-variant bg-surface-container-high/50 hover:border-outline-variant transition"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <Avatar
                                    src={user.avatar}
                                    name={user.name}
                                    size="sm"
                                />
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-on-surface truncate">
                                        {user.name}
                                    </p>
                                    <p className="text-xs text-on-surface-variant font-mono truncate">
                                        #{user.publicId}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => handleUnblock(user._id)}
                                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-lg border border-outline-variant bg-surface-container-high px-3 py-1.5 text-xs font-medium text-on-surface transition hover:bg-surface-container-high"
                            >
                                {t("blocked.unblock")}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
