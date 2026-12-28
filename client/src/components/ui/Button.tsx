import type { ButtonHTMLAttributes, ReactNode } from "react";
import { focusRingClasses, primaryActionClasses } from "./buttonStyles";

type ButtonVariant =
    | "primary"
    | "danger"
    | "secondary"
    | "secondaryLight"
    | "ghost"
    | "outline";
type ButtonSize = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    fullWidth?: boolean;
    children?: ReactNode;
}

const baseClasses = `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition enabled:active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${focusRingClasses}`;

const sizeClasses: Record<ButtonSize, string> = {
    sm: "min-h-11 px-3 py-2 text-xs",
    md: "min-h-11 px-4 py-2.5 text-sm",
    lg: "min-h-12 px-5 py-3 text-base",
    icon: "min-h-11 min-w-11 p-2.5 text-sm",
};

const variantClasses: Record<ButtonVariant, string> = {
    primary: primaryActionClasses,
    danger:
        "bg-danger text-on-danger hover:bg-danger-hover active:bg-danger-active disabled:hover:bg-danger disabled:active:bg-danger",
    secondary:
        "border border-outline-variant bg-surface-container-high text-on-surface hover:bg-surface-container-highest active:bg-surface-container-highest disabled:hover:bg-surface-container-high disabled:active:bg-surface-container-high",
    secondaryLight:
        "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low active:bg-surface-container-low disabled:hover:bg-surface-container-lowest",
    ghost: "bg-transparent text-on-surface-variant hover:bg-primary-soft hover:text-primary active:bg-primary-soft disabled:hover:bg-transparent disabled:active:bg-transparent",
    outline:
        "border border-outline bg-transparent text-on-surface hover:bg-primary-soft hover:text-primary active:bg-primary-soft disabled:hover:bg-transparent disabled:active:bg-transparent",
};

export default function Button({
    variant = "secondary",
    size = "md",
    loading = false,
    fullWidth = false,
    className = "",
    type = "button",
    disabled,
    children,
    ...props
}: ButtonProps) {
    return (
        <button
            {...props}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading || props["aria-busy"] || undefined}
            className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${
                fullWidth ? "w-full" : ""
            } ${className}`.trim()}
        >
            {loading && (
                <span
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-current/40 border-t-current animate-spin"
                />
            )}
            {children}
        </button>
    );
}
