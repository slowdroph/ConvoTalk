import { useTranslation } from "react-i18next";
import { interestLabel } from "../../../i18n/catalogs";
import { formatFullDate } from "../../../i18n/formatters";
import Avatar from "../../../components/ui/Avatar";
import {
    cardInteractiveClasses,
    cardPaddingClasses,
    cardSurfaceClasses,
} from "../../../components/ui/cardStyles";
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
        <article
            className={`${cardSurfaceClasses} ${cardInteractiveClasses} ${cardPaddingClasses} group relative flex h-full flex-col gap-4`}
        >
            <header className="flex items-start gap-3.5">
                <Avatar src={group.avatar} name={group.name} size="card" />
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-base font-semibold text-on-surface ">
                        {group.name}
                    </h3>
                    <span className="text-xs text-on-surface-variant ">
                        {t("groups.card.participants", {
                            count: group.participantCount,
                        })}
                    </span>
                </div>
            </header>

            <p className="line-clamp-2 text-sm text-pretty text-on-surface-variant ">
                {group.description || t("groups.card.noDescription")}
            </p>

            {interests.length > 0 && (
                <ul className="flex flex-wrap items-center gap-1.5">
                    {interests.map((id) => (
                        <li
                            key={id}
                            className="inline-flex items-center rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs text-on-surface   "
                        >
                            {interestLabel(id)}
                        </li>
                    ))}
                    {extraInterests > 0 && (
                        <li className="rounded-md border border-outline-variant bg-surface-container-high px-2 py-1 text-xs text-on-surface-variant   ">
                            +{extraInterests}
                        </li>
                    )}
                </ul>
            )}

            <footer className="mt-auto flex flex-col gap-2 border-t border-outline-variant pt-3 ">
                <span className="text-xs text-on-surface-variant ">
                    {activityLabel}
                </span>
                <div className="grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={() => onPreview(group)}
                        aria-label={t("groups.card.viewAria", {
                            name: group.name,
                        })}
                        className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-outline-variant px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-low    ${FOCUS_RING}`}
                    >
                        {t("groups.card.view")}
                    </button>
                    <button
                        type="button"
                        onClick={() => onJoin(group)}
                        disabled={busy}
                        aria-busy={joining}
                        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-primary-border bg-primary-soft px-3 text-xs font-medium text-primary transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60     ${FOCUS_RING}`}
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
