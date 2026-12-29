import { forwardRef } from "react";
import { useTranslation } from "react-i18next";
import { focusRingClasses } from "../../../../components/ui/buttonStyles";

interface InlineEditButtonProps {
    label: string;
    onClick: () => void;
    expanded?: boolean;
    disabled?: boolean;
}

const InlineEditButton = forwardRef<HTMLButtonElement, InlineEditButtonProps>(
    function InlineEditButton(
        { label, onClick, expanded = false, disabled = false },
        ref,
    ) {
        const { t } = useTranslation("profile");

        return (
            <button
                ref={ref}
                type="button"
                onClick={onClick}
                aria-label={label}
                aria-expanded={expanded}
                disabled={disabled}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded px-1.5 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:no-underline ${focusRingClasses}`}
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                </svg>
                {t("inline.edit")}
            </button>
        );
    },
);

export default InlineEditButton;
