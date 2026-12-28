import { Link } from "react-router-dom";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/ui/Avatar";
import CountryFlag from "../../../components/ui/CountryFlag";
import Icon from "../../../components/ui/Icon";
import PresenceDot from "../../../components/ui/PresenceDot";
import {
    cardInteractiveClasses,
    cardPaddingClasses,
    cardSurfaceClasses,
} from "../../../components/ui/cardStyles";
import { countryName } from "../../../i18n/catalogs";
import { formatFullDate } from "../../../i18n/formatters";
import { formatLastSeen } from "../../../utils/formatLastSeen";
import type { FriendPayload } from "../../../types";

const FOCUS_RING = focusRingClasses;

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
        <article
            className={`${cardSurfaceClasses} ${cardInteractiveClasses} ${cardPaddingClasses} group relative flex h-full flex-col justify-between gap-4`}
        >
            <Link
                to={`/profile/${user._id}`}
                aria-label={t("card.openProfile", { name: user.name })}
                className={`absolute inset-0 z-0 rounded-xl ${FOCUS_RING}`}
            />

            <header className="flex items-start gap-3.5">
                <div className="relative shrink-0">
                    <Avatar src={user.avatar} name={user.name} size="card" />
                    {online && (
                        <PresenceDot
                            online
                            label={t("card.online")}
                            className="absolute bottom-0 right-0"
                        />
                    )}
                </div>

                <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="truncate text-base font-semibold text-on-surface group-hover:underline ">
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
                        <span className="truncate text-xs text-on-surface-variant ">
                            {location}
                        </span>
                    )}
                    <span
                        className={`text-xs ${
                            online
                                ? "font-medium text-primary "
                                : "text-on-surface-variant "
                        }`}
                    >
                        {presenceLabel}
                    </span>
                </div>
            </header>

            <footer className="mt-auto flex items-center gap-2.5 border-t border-outline-variant pt-3 ">
                <button
                    type="button"
                    onClick={() => onRemove(friend)}
                    disabled={busy}
                    className={`relative z-10 inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant px-3.5 text-xs font-medium text-on-surface-variant transition-colors hover:border-error-border hover:bg-error-surface hover:text-error disabled:cursor-not-allowed disabled:opacity-60      ${FOCUS_RING}`}
                >
                    {t("card.remove")}
                </button>
                <button
                    type="button"
                    onClick={() => onStartConversation(friend)}
                    disabled={busy}
                    className={`relative z-10 inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${primaryActionClasses}`}
                >
                    <Icon name="message" className="text-sm" />
                    {t("card.message")}
                </button>
            </footer>
        </article>
    );
}
