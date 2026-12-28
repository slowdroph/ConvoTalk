import type { ButtonHTMLAttributes } from "react";
import { primaryActionClasses } from "../ui/buttonStyles";

interface AuthSubmitButtonProps
    extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
    loading: boolean;
    label: string;
    loadingLabel: string;
}

export default function AuthSubmitButton({
    loading,
    disabled,
    label,
    loadingLabel,
    type = "submit",
    className = "",
    ...props
}: AuthSubmitButtonProps) {
    const isDisabled = disabled || loading;
    return (
        <button
            type={type}
            disabled={isDisabled}
            aria-busy={loading}
            aria-disabled={isDisabled}
            {...props}
            className={`w-full min-h-11 py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 select-none touch-manipulation [-webkit-tap-highlight-color:transparent] shadow-lg shadow-primary/20 transition-[background-color,box-shadow,transform,border-color] duration-150 hover:shadow-primary/30 active:shadow-none motion-safe:active:scale-[0.98] disabled:opacity-50 disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed cursor-pointer ${primaryActionClasses} ${className}`.trim()}
        >
            {loading ? (
                <>
                    <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full border-2 border-current/40 border-t-current animate-spin"
                    />
                    <span>{loadingLabel}</span>
                </>
            ) : (
                <>
                    <span>{label}</span>
                    <svg
                        aria-hidden="true"
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.5}
                        viewBox="0 0 24 24"
                    >
                        <path
                            d="M14 5l7 7m0 0l-7 7m7-7H3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </>
            )}
        </button>
    );
}
