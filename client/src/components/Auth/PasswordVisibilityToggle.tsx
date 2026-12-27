interface PasswordVisibilityToggleProps {
    visible: boolean;
    onToggle: () => void;
    showLabel: string;
    hideLabel: string;
}

export default function PasswordVisibilityToggle({
    visible,
    onToggle,
    showLabel,
    hideLabel,
}: PasswordVisibilityToggleProps) {
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-label={visible ? hideLabel : showLabel}
            className={`absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring ${
                visible
                    ? "text-primary"
                    : "text-on-surface-variant hover:text-on-surface"
            }`}
        >
            {visible ? (
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                    />
                </svg>
            ) : (
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                </svg>
            )}
        </button>
    );
}
