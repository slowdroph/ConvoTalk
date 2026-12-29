import { useId } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { focusRingClasses } from "../../../components/ui/buttonStyles";
import type { Room, User } from "../../../types";

interface GettingStartedProps {
    roomId?: string | null;
    rooms: readonly Pick<Room, "_id">[];
    roomsLoading: boolean;
    roomsError: string | null;
    activeRoomData?: Pick<Room, "_id"> | null;
    user: Pick<User, "verified" | "status"> | null | undefined;
}

const rowClasses = `flex min-h-11 items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-medium text-on-surface transition-colors hover:border-primary-border hover:text-primary ${focusRingClasses}`;

export default function GettingStarted({
    roomId,
    rooms,
    roomsLoading,
    roomsError,
    activeRoomData,
    user,
}: GettingStartedProps) {
    const { t } = useTranslation("chat");
    const headingId = useId();

    if (
        roomId ||
        roomsLoading ||
        roomsError ||
        rooms.length > 0 ||
        activeRoomData
    ) {
        return null;
    }

    const showStatusAction =
        Boolean(user?.verified) &&
        (typeof user?.status !== "string" || user.status.trim().length === 0);

    return (
        <section
            aria-labelledby={headingId}
            className="rounded-2xl border border-outline-variant bg-surface-container p-4"
        >
            <h4
                id={headingId}
                className="text-sm font-semibold text-on-surface"
            >
                {t("gettingStarted.title")}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                {t("gettingStarted.description")}
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                <li>
                    <Link to="/discover" className={rowClasses}>
                        <span>{t("gettingStarted.discoverPeople")}</span>
                        <svg
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M9 5l7 7-7 7"
                            />
                        </svg>
                    </Link>
                </li>
                <li>
                    <Link to="/discover/groups" className={rowClasses}>
                        <span>{t("gettingStarted.exploreGroups")}</span>
                        <svg
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M9 5l7 7-7 7"
                            />
                        </svg>
                    </Link>
                </li>
                {showStatusAction && (
                    <li>
                        <Link to="/profile/edit#status" className={rowClasses}>
                            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                                <span>{t("gettingStarted.addStatus")}</span>
                                <span className="text-xs font-normal text-on-surface-variant">
                                    {t("gettingStarted.optional")}
                                </span>
                            </span>
                            <svg
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M9 5l7 7-7 7"
                                />
                            </svg>
                        </Link>
                    </li>
                )}
            </ul>
        </section>
    );
}
