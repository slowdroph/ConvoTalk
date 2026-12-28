import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import axios from "axios";
import { useSocket } from "../../hooks/useSocket";
import api from "../../services/api";
import { createDirectRoom } from "../../services/rooms";
import { getErrorMessage } from "../../utils/errors";
import { countryName } from "../../i18n/catalogs";
import Avatar from "../ui/Avatar";
import CountryFlag from "../ui/CountryFlag";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../ui/buttonStyles";
import type { PublicUser } from "../../types";

const SUGGESTIONS_LIMIT = 8;

const GRID_CLASS =
    "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3";

const chatIconPath =
    "M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z";

const userIconPath =
    "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z";

interface SuggestedUsersProps {
    onConversationCreated: (roomId: string) => void;
}

interface SuggestedUserCardProps {
    user: PublicUser;
    online: boolean;
    busy: boolean;
    onStart: () => void;
    onViewProfile: () => void;
}

function SuggestedUserCard({
    user,
    online,
    busy,
    onStart,
    onViewProfile,
}: SuggestedUserCardProps) {
    const { t } = useTranslation("chat");
    const statusText =
        user.status || (online ? t("suggestions.online") : t("suggestions.offline"));

    return (
        <li className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-surface-container border border-outline-variant hover:border-primary-border transition">
            <div className="relative">
                <Avatar src={user.avatar} name={user.name} size="lg" />
                <span
                    aria-hidden="true"
                    className={`absolute bottom-1 right-1 w-3.5 h-3.5 border-2 border-surface-container rounded-full ${
                        online ? "bg-presence-online" : "bg-presence-offline"
                    }`}
                />
            </div>
            <div className="min-w-0 w-full text-center">
                <p className="font-medium text-sm text-on-surface truncate">
                    {user.name}
                </p>
                <p className="text-[11px] text-on-surface-variant font-mono truncate mt-0.5">
                    #{user.publicId}
                </p>
                <p
                    className={`mt-1 flex items-center justify-center gap-1.5 text-xs min-w-0 ${
                        !user.status
                            ? online
                                ? "text-presence-online"
                                : "text-presence-offline"
                            : "text-on-surface-variant"
                    }`}
                >
                    {user.country && (
                        <CountryFlag
                            country={user.country}
                            name={countryName(user.country)}
                            className="w-4 h-3"
                        />
                    )}
                    <span className="truncate">{statusText}</span>
                </p>
            </div>
            <div className="flex items-center gap-2 w-full">
                <button
                    type="button"
                    onClick={onStart}
                    disabled={busy}
                    aria-busy={busy}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                >
                    {busy ? (
                        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                        <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                d={chatIconPath}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.8}
                            />
                        </svg>
                    )}
                    {t("suggestions.chat")}
                </button>
                <button
                    type="button"
                    onClick={onViewProfile}
                    title={t("suggestions.viewProfile")}
                    aria-label={t("suggestions.viewProfileOf", {
                        name: user.name,
                    })}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-outline-variant p-2 text-on-surface-variant transition hover:border-primary-border hover:bg-primary-soft hover:text-primary ${focusRingClasses}`}
                >
                    <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            d={userIconPath}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                        />
                    </svg>
                </button>
            </div>
        </li>
    );
}

export default function SuggestedUsers({
    onConversationCreated,
}: SuggestedUsersProps) {
    const { t } = useTranslation("chat");
    const [users, setUsers] = useState<PublicUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [creatingId, setCreatingId] = useState<string | null>(null);
    const navigate = useNavigate();
    const { onlineUsers } = useSocket();

    const fetchSuggestions = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            setError("");
            try {
                const { data } = await api.get("/users/suggestions", {
                    params: { limit: SUGGESTIONS_LIMIT },
                    signal,
                });
                const list = Array.isArray(data) ? data : (data?.data ?? []);
                setUsers(list);
            } catch (err: unknown) {
                if (axios.isCancel(err)) return;
                if (err instanceof Error && err.name === "AbortError") return;
                setError(getErrorMessage(err, t("suggestions.loadError")));
            } finally {
                setLoading(false);
            }
        },
        [t],
    );

    useEffect(() => {
        const controller = new AbortController();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchSuggestions(controller.signal);
        return () => controller.abort();
    }, [fetchSuggestions]);

    const isOnline = (userId: string) =>
        onlineUsers.some((u) => u.userId === userId);

    const handleStartConversation = async (userId: string) => {
        if (creatingId) return;
        setCreatingId(userId);
        setError("");
        try {
            const room = await createDirectRoom(userId);
            onConversationCreated(room._id);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("suggestions.createError")));
        } finally {
            setCreatingId(null);
        }
    };

    if (loading) {
        return (
            <div
                className="w-full max-w-5xl mx-auto"
                role="status"
                aria-live="polite"
                aria-label={t("suggestions.loading")}
            >
                <div className={GRID_CLASS}>
                    {Array.from({ length: SUGGESTIONS_LIMIT }).map((_, i) => (
                        <div
                            key={i}
                            aria-hidden="true"
                            className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-surface-container border border-outline-variant animate-pulse"
                        >
                            <div className="w-20 h-20 rounded-full bg-outline-variant/50" />
                            <div className="h-3 w-24 rounded bg-outline-variant/50" />
                            <div className="h-2.5 w-16 rounded bg-outline-variant/30" />
                            <div className="h-8 w-full rounded-xl bg-outline-variant/40" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="w-full max-w-5xl mx-auto text-center">
                <p role="alert" className="text-error text-sm mb-2">
                    {error}
                </p>
                <button
                    onClick={() => {
                        const controller = new AbortController();
                        fetchSuggestions(controller.signal);
                    }}
                    className="text-primary hover:text-primary-hover text-sm font-medium transition"
                >
                    {t("suggestions.retry")}
                </button>
            </div>
        );
    }

    if (users.length === 0) {
        return null;
    }

    return (
        <div className="w-full max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-3 px-1">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    {t("suggestions.title")}
                </h4>
                <span className="text-[10px] font-mono text-primary lowercase">
                    {t("suggestions.userCount", { count: users.length })}
                </span>
            </div>
            <ul className={GRID_CLASS}>
                {users.map((user) => (
                    <SuggestedUserCard
                        key={user._id}
                        user={user}
                        online={isOnline(user._id)}
                        busy={creatingId === user._id}
                        onStart={() => handleStartConversation(user._id)}
                        onViewProfile={() => navigate(`/profile/${user._id}`)}
                    />
                ))}
            </ul>
        </div>
    );
}
