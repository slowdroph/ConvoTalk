import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { countryName, interestLabel, spokenLanguageLabel } from "../../../i18n/catalogs";
import { formatFullDate } from "../../../i18n/formatters";
import { formatLastSeen } from "../../../utils/formatLastSeen";
import Avatar from "../../../components/ui/Avatar";
import CountryFlag from "../../../components/ui/CountryFlag";
import Icon from "../../../components/ui/Icon";
import { FOCUS_RING } from "../utils";
import type { DiscoverUser, FriendshipState } from "../../../types";
import FriendshipAction from "../../friends/components/FriendshipAction";

interface DiscoverUserCardProps {
    user: DiscoverUser;
    online: boolean;
    busy: boolean;
    starting: boolean;
    friendship: FriendshipState;
    onFriendshipChange: (userId: string, next: FriendshipState) => void;
    onStartConversation: (user: DiscoverUser) => void;
}

export default function DiscoverUserCard({
    user,
    online,
    busy,
    starting,
    friendship,
    onFriendshipChange,
    onStartConversation,
}: DiscoverUserCardProps) {
    const { t } = useTranslation("discover");
    const interests = user.interests.slice(0, 2);
    const extraInterests = user.interests.length - interests.length;
    const languages = user.languages.slice(0, 3);
    const extraLanguages = user.languages.length - languages.length;
    const location = [user.city, user.country ? countryName(user.country) : ""]
        .filter(Boolean)
        .join(", ");

    const activityLabel = user.lastSeen
        ? formatLastSeen(user.lastSeen, {
              dateLabel: (date) =>
                  t("card.lastSeenDate", { date: formatFullDate(date) }),
          })
        : null;

    return (
        <article className="group relative flex h-full flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40 focus-within:border-emerald-500/40 dark:border-noir-border dark:bg-noir-surface">
            <Link
                to={`/profile/${user._id}`}
                aria-label={t("card.openProfile", { name: user.name })}
                className={`absolute inset-0 z-0 rounded-2xl ${FOCUS_RING}`}
            />

            <div className="flex flex-col gap-3.5">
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
                            {online ? t("card.online") : activityLabel}
                        </span>
                    </div>
                </header>

                {user.bio && (
                    <p className="text-sm text-pretty text-slate-600 dark:text-noir-text-muted">
                        {user.bio}
                    </p>
                )}

                {interests.length > 0 && (
                    <ul className="flex flex-wrap items-center gap-1.5">
                        {interests.map((id) => (
                            <li
                                key={id}
                                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 dark:border-noir-border dark:bg-noir-surface-alt/60 dark:text-noir-text-bright"
                            >
                                {interestLabel(id)}
                            </li>
                        ))}
                        {extraInterests > 0 && (
                            <li className="rounded-md border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] text-slate-500 dark:border-noir-border dark:bg-noir-surface-alt dark:text-noir-text-muted">
                                +{extraInterests}
                            </li>
                        )}
                    </ul>
                )}

                {languages.length > 0 && (
                    <span className="text-[11px] text-slate-500 dark:text-noir-text-muted">
                        {t("card.speaks")}{" "}
                        <span>
                            {languages
                                .map((code) => spokenLanguageLabel(code))
                                .join(" · ")}
                            {extraLanguages > 0 ? ` +${extraLanguages}` : ""}
                        </span>
                    </span>
                )}
            </div>

            <footer className="mt-auto flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-noir-border">
                <FriendshipAction
                    state={friendship}
                    userId={user._id}
                    onChange={(next) => onFriendshipChange(user._id, next)}
                    fullWidth
                    tone="solid"
                />

                <div className="grid grid-cols-2 gap-2">
                    <span
                        aria-hidden="true"
                        className="flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors group-hover:bg-slate-50 dark:border-noir-border dark:text-noir-text-bright dark:group-hover:bg-noir-surface-alt"
                    >
                        {t("card.viewProfile")}
                    </span>
                    <button
                        type="button"
                        onClick={() => onStartConversation(user)}
                        disabled={busy}
                        aria-busy={starting}
                        className={`relative z-10 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/60 ${FOCUS_RING}`}
                    >
                        {starting ? (
                            <span
                                aria-hidden="true"
                                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                            />
                        ) : (
                            <Icon name="message" className="text-sm" />
                        )}
                        {starting ? t("card.starting") : t("card.chat")}
                    </button>
                </div>
            </footer>
        </article>
    );
}
