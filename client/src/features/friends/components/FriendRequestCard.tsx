import { Link } from "react-router-dom";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/ui/Avatar";
import CountryFlag from "../../../components/ui/CountryFlag";
import {
    cardInteractiveClasses,
    cardPaddingClasses,
    cardSurfaceClasses,
} from "../../../components/ui/cardStyles";
import { countryName } from "../../../i18n/catalogs";
import type { FriendRequest } from "../../../types";

const FOCUS_RING = focusRingClasses;

const SECONDARY =
    "relative z-10 inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-outline-variant px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60   ";
const PRIMARY =
    `relative z-10 inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${primaryActionClasses}`;

interface FriendRequestCardProps {
    request: FriendRequest;
    busy: boolean;
    onAccept: (request: FriendRequest) => void;
    onReject: (request: FriendRequest) => void;
    onCancel: (request: FriendRequest) => void;
}

export default function FriendRequestCard({
    request,
    busy,
    onAccept,
    onReject,
    onCancel,
}: FriendRequestCardProps) {
    const { t } = useTranslation("friends");
    const { user, direction } = request;
    const location = [user.city, user.country ? countryName(user.country) : ""]
        .filter(Boolean)
        .join(", ");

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
                <Avatar src={user.avatar} name={user.name} size="card" />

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
                    <span className="text-xs text-on-surface-variant ">
                        {direction === "incoming"
                            ? t("request.incomingLabel")
                            : t("request.outgoingLabel")}
                    </span>
                </div>
            </header>

            <footer className="mt-auto flex items-center gap-2.5 border-t border-outline-variant pt-3 ">
                {direction === "incoming" ? (
                    <>
                        <button
                            type="button"
                            onClick={() => onReject(request)}
                            disabled={busy}
                            className={`${SECONDARY} ${FOCUS_RING}`}
                        >
                            {t("request.reject")}
                        </button>
                        <button
                            type="button"
                            onClick={() => onAccept(request)}
                            disabled={busy}
                            className={`${PRIMARY} ${FOCUS_RING}`}
                        >
                            {t("request.accept")}
                        </button>
                    </>
                ) : (
                    <>
                        <span
                            aria-hidden="true"
                            className="relative z-10 inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-outline-variant px-3 text-xs font-medium text-on-surface-variant  "
                        >
                            {t("request.pending")}
                        </span>
                        <button
                            type="button"
                            onClick={() => onCancel(request)}
                            disabled={busy}
                            className={`${SECONDARY} ${FOCUS_RING}`}
                        >
                            {t("request.cancel")}
                        </button>
                    </>
                )}
            </footer>
        </article>
    );
}
