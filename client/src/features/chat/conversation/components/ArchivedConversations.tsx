import type { ReactNode, Ref } from "react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { focusRingClasses } from "../../../../components/ui/buttonStyles";
import type { Room } from "../../../../types";

interface ArchivedConversationsProps {
    rooms: Room[];
    onBack: () => void;
    backButtonRef?: Ref<HTMLButtonElement>;
    renderRow: (room: Room) => ReactNode;
}

export default function ArchivedConversations({
    rooms,
    onBack,
    backButtonRef,
    renderRow,
}: ArchivedConversationsProps) {
    const { t } = useTranslation("chat");
    const headingId = useId();

    return (
        <div>
            <div className="px-2 pt-2">
                <button
                    ref={backButtonRef}
                    type="button"
                    onClick={onBack}
                    className={`inline-flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface ${focusRingClasses}`}
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15 18l-6-6 6-6"
                        />
                    </svg>
                    <span>{t("sidebar.archived.back")}</span>
                </button>
            </div>

            <div className="px-4 py-1.5">
                <h3
                    id={headingId}
                    className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider"
                >
                    {t("sidebar.sections.archived")}
                </h3>
            </div>

            {rooms.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-on-surface-variant">
                    {t("sidebar.archived.empty")}
                </p>
            ) : (
                <ul
                    aria-labelledby={headingId}
                    className="px-2 space-y-1.5"
                >
                    {rooms.map((room) => renderRow(room))}
                </ul>
            )}
        </div>
    );
}
