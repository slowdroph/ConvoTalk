import { useTranslation } from "react-i18next";
import Button from "./Button";
import Dialog from "./Dialog";

interface ConfirmDialogProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    confirmDisabled?: boolean;
    cancelDisabled?: boolean;
    extraButton?: {
        label: string;
        onExtra: () => void;
    };
    onConfirm: () => void;
    onCancel: () => void;
}

function AlertIcon() {
    return (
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
                d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
            />
        </svg>
    );
}

export default function ConfirmDialog({
    isOpen,
    title,
    message,
    confirmLabel,
    cancelLabel,
    danger = false,
    confirmDisabled = false,
    cancelDisabled = false,
    extraButton,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    const { t } = useTranslation("common");

    return (
        <Dialog
            open={isOpen}
            title={title}
            description={message}
            tone={danger ? "danger" : "default"}
            icon={danger ? <AlertIcon /> : undefined}
            onClose={onCancel}
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="whitespace-nowrap"
                        onClick={onCancel}
                        disabled={cancelDisabled}
                        data-autofocus="true"
                    >
                        {cancelLabel ?? t("actions.cancel")}
                    </Button>
                    {extraButton && (
                        <Button
                            variant="outline"
                            className="whitespace-nowrap"
                            onClick={extraButton.onExtra}
                            disabled={cancelDisabled}
                        >
                            {extraButton.label}
                        </Button>
                    )}
                    <Button
                        variant={danger ? "danger" : "primary"}
                        className="whitespace-nowrap"
                        onClick={onConfirm}
                        disabled={confirmDisabled}
                    >
                        {confirmLabel ?? t("actions.confirm")}
                    </Button>
                </>
            }
        />
    );
}
