import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/ui/Avatar";
import CountryFlag from "../../../components/ui/CountryFlag";
import Icon from "../../../components/ui/Icon";
import { countryName } from "../../../i18n/catalogs";
import { formatFullDate } from "../../../i18n/formatters";
import { formatLastSeen } from "../../../utils/formatLastSeen";
import type { FriendPayload } from "../../../types";

const FOCUS_RING =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-noir-surface";

interface FriendCardProps {
    friend: FriendPayload;
    online: boolean;
    lastSeen?: string | null;
    busy: boolean;
    onStartConversation: (friend: FriendPayload) => void;
    onRemove: (friend: FriendPayload) => void;
}

export default function FriendCard({
    friend,
    online,
    lastSeen,
    busy,
    onStartConversation,
    onRemove,
}: FriendCardProps) {
    const { t } = useTranslation("friends");
    const { user } = friend;
    const location = [user.city, user.country ? countryName(user.country) : ""]
        .filter(Boolean)
        .join(", ");
    const resolvedLastSeen = lastSeen ?? user.lastSeen;
    const presenceLabel = online
        ? t("card.online")
        : resolvedLastSeen
          ? formatLastSeen(resolvedLastSeen, {
                dateLabel: (date) =>
                    t("card.lastSeenDate", { date: formatFullDate(date) }),
            })
          : t("card.offline");

    return (
        <article className="group relative flex h-full flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40 focus-within:border-emerald-500/40 dark:border-noir-border dark:bg-noir-surface">
            <Link
                to={`/profile/${user._id}`}
                aria-label={t("card.openProfile", { name: user.name })}
                className={`absolute inset-0 z-0 rounded-2xl ${FOCUS_RING}`}
            />

            <header className="flex items-start gap-3.5">
                <div className="relative shrink-0">
                    <Avatar src={user.avatar} name={user.name} size="card" />
                    {online && (
                        <span
                            role="status"
                            aria-label={t("card.online")}
                            className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-noir-surface"
                        />
                    )}
                </div>

                <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="truncate text-base font-semibold text-slate-900 group-hover:underline dark:text-noir-text-bright">
                            {user.name}
                        </h3>
                        {user.country && (
                            <CountryFlag
                                country={user.country}
                                name={countryName(user.country)}
                                className="h-3.5 w-5"
                            />
                        )}
                    </div>
                    {location && (
                        <span className="truncate text-xs text-slate-600 dark:text-noir-text-muted">
                            {location}
                        </span>
                    )}
                    <span
                        className={`text-[11px] ${
                            online
                                ? "font-medium text-emerald-600 dark:text-emerald-400"
                                : "text-slate-500 dark:text-noir-text-muted"
                        }`}
                    >
                        {presenceLabel}
                    </span>
                </div>
            </header>

            <footer className="mt-auto flex items-center gap-2.5 border-t border-slate-200 pt-3 dark:border-noir-border">
                <button
                    type="button"
                    onClick={() => onRemove(friend)}
                    disabled={busy}
                    className={`relative z-10 inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-noir-border dark:text-noir-text-muted dark:hover:border-red-900/60 dark:hover:bg-red-950/30 dark:hover:text-red-400 ${FOCUS_RING}`}
                >
                    {t("card.remove")}
                </button>
                <button
                    type="button"
                    onClick={() => onStartConversation(friend)}
                    disabled={busy}
                    className={`relative z-10 inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-600 px-3 text-xs font-medium text-on-accent transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 ${FOCUS_RING}`}
                >
                    <Icon name="message" className="text-sm" />
                    {t("card.message")}
                </button>
            </footer>
        </article>
    );
}
