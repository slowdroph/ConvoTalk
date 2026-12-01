import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/ui/Avatar";
import type { FriendPayload } from "../../../types";

const FOCUS_RING =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-noir-surface";

interface FriendCardProps {
    friend: FriendPayload;
    online: boolean;
    busy: boolean;
    onStartConversation: (friend: FriendPayload) => void;
    onRemove: (friend: FriendPayload) => void;
}

export default function FriendCard({
    friend,
    online,
    busy,
    onStartConversation,
    onRemove,
}: FriendCardProps) {
    const { t } = useTranslation("friends");
    const { user } = friend;

    return (
        <article className="group relative flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40 focus-within:border-emerald-500/40 dark:border-noir-border dark:bg-noir-surface">
            <Link
                to={`/profile/${user._id}`}
                aria-label={t("card.openProfile", { name: user.name })}
                className={`absolute inset-0 z-0 rounded-2xl ${FOCUS_RING}`}
            />

            <div className="flex items-start gap-3">
                <div className="relative shrink-0">
                    <Avatar src={user.avatar} name={user.name} size="lg" />
                    {online && (
                        <span
                            role="status"
                            aria-label={t("card.online")}
                            className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500 dark:border-noir-surface"
                        />
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="block max-w-full truncate text-sm font-semibold text-slate-900 group-hover:underline dark:text-noir-text-bright">
                        {user.name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-500 dark:text-noir-text-muted">
                        #{user.publicId}
                    </p>
                    {user.country && (
                        <p className="mt-1 truncate text-xs text-slate-600 dark:text-noir-text-muted">
                          {user.country}
                        </p>
                    )}
                    <p
                        className={`mt-1 text-[11px] ${
                            online
                                ? "font-medium text-emerald-600 dark:text-emerald-400"
                                : "text-slate-500 dark:text-noir-text-muted"
                        }`}
                    >
                        {online ? t("card.online") : t("card.friend")}
                    </p>
                </div>
            </div>

            <div className="mt-auto flex items-center gap-2 pt-1">
                <button
                    type="button"
                    onClick={() => onRemove(friend)}
                    disabled={busy}
                    className={`relative z-10 inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt ${FOCUS_RING}`}
                >
                    {t("card.remove")}
                </button>
                <button
                    type="button"
                    onClick={() => onStartConversation(friend)}
                    disabled={busy}
                    className={`relative z-10 inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/60 ${FOCUS_RING}`}
                >
                    {t("card.message")}
                </button>
            </div>
        </article>
    );
}