import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import {
    fieldBaseClasses,
    fieldErrorClasses,
    fieldHintClasses,
    fieldLabelClasses,
} from "./fieldStyles";

interface TextFieldProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> {
    id: string;
    label: string;
    leadingIcon?: ReactNode;
    trailing?: ReactNode;
    hint?: string;
    error?: string;
    inputRef?: Ref<HTMLInputElement>;
    className?: string;
    inputClassName?: string;
}

export default function TextField({
    id,
    label,
    leadingIcon,
    trailing,
    hint,
    error,
    inputRef,
    className = "",
    inputClassName = "",
    required,
    ...props
}: TextFieldProps) {
    const describedBy = [
        props["aria-describedby"],
        hint && !error ? `${id}-hint` : null,
        error ? `${id}-error` : null,
    ]
        .filter(Boolean)
        .join(" ");

    const padding = `${leadingIcon ? "pl-10" : "pl-3.5"} ${
        trailing ? "pr-12" : "pr-3.5"
    } py-2.5`;

    return (
        <div className={`space-y-1.5 ${className}`.trim()}>
            <label htmlFor={id} className={fieldLabelClasses}>
                {label}
            </label>
            <div className="relative rounded-lg shadow-sm">
                {leadingIcon && (
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-on-surface-variant">
                        {leadingIcon}
                    </div>
                )}
                <input
                    {...props}
                    id={id}
                    ref={inputRef}
                    required={required}
                    aria-invalid={error ? true : props["aria-invalid"]}
                    aria-describedby={describedBy || undefined}
                    className={`${fieldBaseClasses} ${padding} ${inputClassName}`.trim()}
                />
                {trailing}
            </div>
            {hint && !error && (
                <p id={`${id}-hint`} className={fieldHintClasses}>
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${id}-error`} className={fieldErrorClasses}>
                    {error}
                </p>
            )}
        </div>
    );
}
