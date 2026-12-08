import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/ui/Avatar";
import CountryFlag from "../../../components/ui/CountryFlag";
import { countryName } from "../../../i18n/catalogs";
import type { FriendRequest } from "../../../types";

const FOCUS_RING =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-noir-surface";

const SECONDARY =
    "relative z-10 inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt";
const PRIMARY =
    "relative z-10 inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border border-emerald-600 bg-emerald-600 px-3 text-xs font-medium text-on-accent transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500";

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
        <article className="group relative flex h-full flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:border-emerald-500/40 focus-within:border-emerald-500/40 dark:border-noir-border dark:bg-noir-surface">
            <Link
                to={`/profile/${user._id}`}
                aria-label={t("card.openProfile", { name: user.name })}
                className={`absolute inset-0 z-0 rounded-2xl ${FOCUS_RING}`}
            />

            <header className="flex items-start gap-3.5">
                <Avatar src={user.avatar} name={user.name} size="card" />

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
                    <span className="text-[11px] text-slate-500 dark:text-noir-text-muted">
                        {direction === "incoming"
                            ? t("request.incomingLabel")
                            : t("request.outgoingLabel")}
                    </span>
                </div>
            </header>

            <footer className="mt-auto flex items-center gap-2.5 border-t border-slate-200 pt-3 dark:border-noir-border">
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
                            className="relative z-10 inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-500 dark:border-noir-border dark:text-noir-text-muted"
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
