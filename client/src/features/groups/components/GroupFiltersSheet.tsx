import { useTranslation } from "react-i18next";
import Modal from "../../../components/ui/Modal";
import GroupFilters from "./GroupFilters";
import { FOCUS_RING } from "../../discover/utils";
import type { GroupFilterState } from "../utils";

interface GroupFiltersSheetProps {
    open: boolean;
    onClose: () => void;
    value: GroupFilterState;
    hasFilters: boolean;
    onChange: (patch: Partial<GroupFilterState>) => void;
    onClear: () => void;
}

export default function GroupFiltersSheet({
    open,
    onClose,
    value,
    hasFilters,
    onChange,
    onClear,
}: GroupFiltersSheetProps) {
    const { t } = useTranslation("discover");

    if (!open) return null;

    return (
        <Modal
            open={open}
            onClose={onClose}
            variant="sheet"
            label={t("filters.title")}
            panelClassName="rounded-t-2xl border-t border-outline-variant bg-surface-container-lowest shadow-2xl"
        >
            <div className="flex items-center justify-between gap-2 px-4 pt-3">
                <h2 className="text-sm font-bold tracking-wide text-on-surface">
                    {t("filters.title")}
                </h2>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("filters.close")}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container ${FOCUS_RING}`}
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
                            d="M6 18 18 6M6 6l12 12"
                        />
                    </svg>
                </button>
            </div>

            <div className="custom-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                <GroupFilters
                    value={value}
                    hasFilters={hasFilters}
                    onChange={onChange}
                    onClear={onClear}
                    idPrefix="groups-mobile"
                    variant="plain"
                    showHeader={false}
                />
            </div>

            <div className="flex items-center gap-2 border-t border-outline-variant px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                <button
                    type="button"
                    onClick={onClear}
                    disabled={!hasFilters}
                    className={`inline-flex min-h-11 items-center rounded-xl border border-outline-variant px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                >
                    {t("filters.clear")}
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-primary-border bg-primary-soft px-4 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft ${FOCUS_RING}`}
                >
                    {t("filters.showResults")}
                </button>
            </div>
        </Modal>
    );
}
