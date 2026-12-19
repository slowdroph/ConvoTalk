import { useTranslation } from "react-i18next";
import { interestLabel } from "../../../i18n/catalogs";
import { formatFullDate } from "../../../i18n/formatters";
import Avatar from "../../../components/ui/Avatar";
import { FOCUS_RING } from "../../discover/utils";
import type { PublicGroup } from "../../../types";

interface PublicGroupCardProps {
    group: PublicGroup;
    joining: boolean;
    busy: boolean;
    onPreview: (group: PublicGroup) => void;
    onJoin: (group: PublicGroup) => void;
}

export default function PublicGroupCard({
    group,
    joining,
    busy,
    onPreview,
    onJoin,
}: PublicGroupCardProps) {
    const { t } = useTranslation("discover");
    const interests = group.interests.slice(0, 3);
    const extraInterests = group.interests.length - interests.length;
    const activityDate = group.lastMessageAt ?? group.createdAt;
    const activityLabel = group.lastMessageAt
        ? t("groups.card.lastActivity", {
              date: formatFullDate(activityDate),
          })
        : t("groups.card.createdAt", {
              date: formatFullDate(activityDate),
          });

    return (
        <article className="group relative flex h-full flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40 focus-within:border-emerald-500/40 dark:border-noir-border dark:bg-noir-surface">
            <header className="flex items-start gap-3.5">
                <Avatar src={group.avatar} name={group.name} size="card" />
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-base font-semibold text-slate-900 dark:text-noir-text-bright">
                        {group.name}
                    </h3>
                    <span className="text-xs text-slate-600 dark:text-noir-text-muted">
                        {t("groups.card.participants", {
                            count: group.participantCount,
                        })}
                    </span>
                </div>
            </header>

            <p className="line-clamp-2 text-sm text-pretty text-slate-600 dark:text-noir-text-muted">
                {group.description || t("groups.card.noDescription")}
            </p>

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

            <footer className="mt-auto flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-noir-border">
                <span className="text-[11px] text-slate-500 dark:text-noir-text-muted">
                    {activityLabel}
                </span>
                <div className="grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={() => onPreview(group)}
                        aria-label={t("groups.card.viewAria", {
                            name: group.name,
                        })}
                        className={`inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt ${FOCUS_RING}`}
                    >
                        {t("groups.card.view")}
                    </button>
                    <button
                        type="button"
                        onClick={() => onJoin(group)}
                        disabled={busy}
                        aria-busy={joining}
                        className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/60 ${FOCUS_RING}`}
                    >
                        {joining && (
                            <span
                                aria-hidden="true"
                                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                            />
                        )}
                        {joining
                            ? t("groups.card.joining")
                            : t("groups.card.join")}
                    </button>
                </div>
            </footer>
        </article>
    );
}
