import type { ButtonHTMLAttributes } from "react";
import { primaryActionClasses } from "./buttonStyles";

type ButtonVariant =
    | "primary"
    | "danger"
    | "secondary"
    | "secondaryLight"
    | "ghost"
    | "outline";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
}

const baseClasses =
    "px-3 py-2 min-h-[44px] flex items-center justify-center font-medium rounded-lg transition enabled:active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

const variantClasses: Record<ButtonVariant, string> = {
    primary: primaryActionClasses,
    danger: "bg-red-600 hover:bg-red-700 text-on-accent",
    secondary: "bg-zinc-800 hover:bg-zinc-700 text-zinc-300",
    secondaryLight:
        "bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 dark:bg-zinc-800 dark:border-transparent dark:hover:bg-zinc-700 dark:text-zinc-300",
    ghost: "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-noir-text-muted dark:hover:bg-white/5 dark:hover:text-noir-text-bright",
    outline:
        "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-noir-text-bright dark:hover:bg-white/10",
};

export default function Button({
    variant = "secondary",
    className = "",
    type = "button",
    ...props
}: ButtonProps) {
    return (
        <button
            type={type}
            className={`${baseClasses} ${variantClasses[variant]} ${className}`.trim()}
            {...props}
        />
    );
}
