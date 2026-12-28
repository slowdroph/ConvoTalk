import { focusRingClasses } from "./buttonStyles";

export const fieldBaseClasses = `min-h-11 w-full rounded-lg border border-outline bg-surface-container-lowest px-3.5 py-2.5 text-sm text-on-surface transition-colors placeholder:text-on-surface-variant focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${focusRingClasses}`;

export const fieldLabelClasses = "block font-geist text-xs font-semibold text-on-surface";
export const fieldHintClasses = "text-xs leading-relaxed text-on-surface-variant";
export const fieldErrorClasses = "text-xs text-error";
