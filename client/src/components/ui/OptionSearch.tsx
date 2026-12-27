import { useTranslation } from "react-i18next";

interface OptionSearchProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    label?: string;
    className?: string;
    id?: string;
}

const DEFAULT_CLASS =
    "min-h-11 w-full rounded-lg border border-outline bg-surface-container-lowest py-1.5 pl-8 pr-2.5 text-xs text-on-surface outline-none transition placeholder:text-on-surface-variant focus:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export default function OptionSearch({
    value,
    onChange,
    placeholder,
    label,
    className = DEFAULT_CLASS,
    id,
}: OptionSearchProps) {
    const { t } = useTranslation("common");

    return (
        <div className="relative">
            <svg
                xmlns="http://www.w3.org/2000/svg"
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-variant"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
            >
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                />
            </svg>
            <input
                id={id}
                type="search"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder ?? t("optionSearch.placeholder")}
                aria-label={label ?? t("optionSearch.label")}
                className={className}
            />
        </div>
    );
}
