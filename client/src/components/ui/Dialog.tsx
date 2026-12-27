import { useId } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Modal from "./Modal";

export type DialogTone = "default" | "danger";

interface DialogProps {
    open: boolean;
    title: string;
    description?: string;
    tone?: DialogTone;
    icon?: ReactNode;
    maxWidth?: "sm" | "md" | "lg" | "xl";
    onClose: () => void;
    children?: ReactNode;
    footer?: ReactNode;
}

const widthClasses: Record<NonNullable<DialogProps["maxWidth"]>, string> = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
};

const tonePanelClasses: Record<DialogTone, string> = {
    default: "border-slate-200 dark:border-white/10",
    danger: "border-red-500/25",
};

const toneHairlineClasses: Record<DialogTone, string> = {
    default: "via-emerald-400/60",
    danger: "via-red-400/60",
};

const toneIconClasses: Record<DialogTone, string> = {
    default:
        "border-emerald-500/30 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400",
    danger:
        "border-red-500/30 bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400",
};

export default function Dialog({
    open,
    title,
    description,
    tone = "default",
    icon,
    maxWidth = "sm",
    onClose,
    children,
    footer,
}: DialogProps) {
    const { t } = useTranslation("common");
    const titleId = useId();
    const descriptionId = useId();

    if (!open) return null;

    return (
        <Modal
            open={open}
            onClose={onClose}
            labelledBy={titleId}
            describedBy={description ? descriptionId : undefined}
            layerClassName="animate-messageEnter"
            panelClassName={`max-h-[85vh] w-full overflow-hidden rounded-2xl border bg-white shadow-2xl shadow-black/40 animate-popIn dark:bg-noir-surface ${
                widthClasses[maxWidth]
            } ${tonePanelClasses[tone]} ${footer ? "" : "pb-5"}`}
        >
            <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${toneHairlineClasses[tone]}`}
            />

            <header className="flex items-start gap-3 px-5 pt-5">
                {icon && (
                    <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${toneIconClasses[tone]}`}
                    >
                        {icon}
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <h2
                        id={titleId}
                        className="text-base font-semibold leading-tight text-slate-900 dark:text-white"
                    >
                        {title}
                    </h2>
                    {description && (
                        <p
                            id={descriptionId}
                            className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-noir-text-muted"
                        >
                            {description}
                        </p>
                    )}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("actions.close")}
                    className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring dark:text-noir-text-muted dark:hover:bg-white/5 dark:hover:text-white"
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
            </header>

            {children && (
                <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pt-4">
                    {children}
                </div>
            )}

            {footer && (
                <div
                    data-dialog-footer=""
                    className="mt-4 flex flex-col gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:flex-wrap sm:justify-end dark:border-white/10"
                >
                    {footer}
                </div>
            )}
        </Modal>
    );
}
