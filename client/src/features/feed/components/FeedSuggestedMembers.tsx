import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSocket } from "../../../hooks/useSocket";
import { useToast } from "../../../contexts/ToastContext";
import { getErrorMessage } from "../../../utils/errors";
import { countryName } from "../../../i18n/catalogs";
import { createDirectRoom } from "../../../services/rooms";
import api from "../../../services/api";
import Avatar from "../../../components/ui/Avatar";
import PresenceDot from "../../../components/ui/PresenceDot";
import {
    cardPaddingClasses,
    cardSurfaceClasses,
} from "../../../components/ui/cardStyles";
import CountryFlag from "../../../components/ui/CountryFlag";
import type { PublicUser } from "../../../types";

const SUGGESTIONS_LIMIT = 4;

interface FeedSuggestedMembersProps {
    onOpenProfile: (user: PublicUser) => void;
    onConversationCreated: (roomId: string) => void;
}

export default function FeedSuggestedMembers({
    onOpenProfile,
    onConversationCreated,
}: FeedSuggestedMembersProps) {
    const { t } = useTranslation("feed");
    const { onlineUsers } = useSocket();
    const { showToast } = useToast();
    const [users, setUsers] = useState<PublicUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [startingId, setStartingId] = useState<string | null>(null);
    const requestIdRef = useRef(0);

    const load = useCallback(async () => {
        const requestId = ++requestIdRef.current;
        setLoading(true);
        setError(null);

        try {
            const { data } = await api.get<PublicUser[]>("/users/suggestions", {
                params: { limit: SUGGESTIONS_LIMIT },
            });
            if (requestId !== requestIdRef.current) return;
            setUsers(data);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;
            setError(
                getErrorMessage(err, t("suggested.loadError")),
            );
        } finally {
            if (requestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [t]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void load();
    }, [load]);

    const onlineIds = new Set(onlineUsers.map((user) => user.userId));
    const onlineCount = users.filter((user) =>
        onlineIds.has(user._id),
    ).length;

    const handleStartConversation = async (userId: string) => {
        if (startingId) return;
        setStartingId(userId);

        try {
            const room = await createDirectRoom(userId);
            onConversationCreated(room._id);
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("suggested.startError")),
            });
        } finally {
            setStartingId(null);
        }
    };

    return (
        <section
            aria-label={t("suggested.aria")}
            className={`${cardSurfaceClasses} ${cardPaddingClasses} flex flex-col gap-4`}
        >
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold tracking-wide text-on-surface ">
                    {t("suggested.title")}
                </h2>
                <span className="font-geist text-xs font-medium text-primary ">
                    {t("suggested.onlineCount", { count: onlineCount })}
                </span>
            </div>

            {loading && users.length === 0 && (
                <div className="space-y-3">
                    {[0, 1, 2].map((index) => (
                        <div
                            key={index}
                            className="flex animate-pulse items-center gap-2.5"
                        >
                            <div className="h-9 w-9 rounded-full bg-surface-container-highest " />
                            <div className="flex-1 space-y-2">
                                <div className="h-2.5 w-24 rounded bg-surface-container-highest " />
                                <div className="h-2 w-16 rounded bg-surface-container-high " />
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {!loading && error && (
                <div className="text-center">
                    <p className="text-xs text-error ">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={() => void load()}
                        className="mt-2 inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-primary hover:underline "
                    >
                        {t("suggested.retry")}
                    </button>
                </div>
            )}

            {!loading && !error && users.length === 0 && (
                <p className="text-xs text-on-surface-variant ">
                    {t("suggested.empty")}
                </p>
            )}

            {users.length > 0 && (
                <ul className="flex flex-col divide-y divide-outline-variant ">
                    {users.map((member) => {
                        const online = onlineIds.has(member._id);
                        return (
                            <li
                                key={member._id}
                                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 transition-colors hover:bg-surface-container-low "
                            >
                                <button
                                    type="button"
                                    onClick={() => onOpenProfile(member)}
                                    aria-label={t("suggested.openProfileOf", {
                                        name: member.name,
                                    })}
                                    className="flex min-h-11 min-w-0 items-center gap-2.5 text-left"
                                >
                                    <span className="relative shrink-0">
                                        <Avatar
                                            src={member.avatar}
                                            name={member.name}
                                            size="sm"
                                        />
                                        <PresenceDot
                                            online={online}
                                            size="xs"
                                            className="absolute bottom-0 right-0"
                                        />
                                    </span>
                                    <span className="flex min-w-0 flex-col">
                                        <span className="flex items-center gap-1 truncate text-xs font-semibold text-on-surface ">
                                            <span className="truncate">
                                                {member.name}
                                            </span>
                                            {member.country && (
                                                <CountryFlag
                                                    country={member.country}
                                                    name={countryName(
                                                        member.country,
                                                    )}
                                                    className="h-2.5 w-4"
                                                />
                                            )}
                                        </span>
                                        <span className="truncate font-mono text-xs text-on-surface-variant ">
                                            {member.publicId
                                                ? `#${member.publicId}`
                                                : online
                                                  ? t("suggested.available")
                                                  : t("suggested.offline")}
                                        </span>
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        void handleStartConversation(member._id)
                                    }
                                    disabled={startingId === member._id}
                                    aria-label={t("suggested.chatWith", {
                                        name: member.name,
                                    })}
                                    title={t("suggested.chat")}
                                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-primary-border bg-primary-soft text-primary transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60    "
                                >
                                    {startingId === member._id ? (
                                        <span className="block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                    ) : (
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className="h-3.5 w-3.5"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                                            />
                                        </svg>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
