import {
    fieldBaseClasses,
    fieldErrorClasses,
    fieldHintClasses,
    fieldLabelClasses,
} from "../ui/fieldStyles";

export const authCardClasses =
    "w-full rounded-2xl border border-outline-variant bg-surface-container-lowest/95 p-6 shadow-2xl backdrop-blur-xl transition duration-300 hover:border-primary-border sm:p-8";

export const authFieldClasses = fieldBaseClasses;
export const authLabelClasses = fieldLabelClasses;
export const authHintClasses = fieldHintClasses;
export const authErrorClasses = fieldErrorClasses;

export const authMutedClasses = "text-on-surface-variant";

export const authLinkClasses =
    "rounded-sm font-medium text-primary underline-offset-4 transition-colors hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export const authAlertErrorClasses =
    "rounded-xl border border-error-border bg-error-surface px-4 py-3 text-sm text-error";

export const authIconTileClasses =
    "flex items-center justify-center rounded-2xl bg-primary-soft text-primary ring-1 ring-primary-border";

export const authChipClasses =
    "inline-flex items-center gap-2 rounded-full border border-primary-border bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary";

export const authSecondaryActionClasses =
    "inline-flex w-full items-center justify-center rounded-xl border border-outline bg-surface-container px-4 py-3 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";
