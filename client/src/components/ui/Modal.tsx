import type { KeyboardEventHandler, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useModalDialog } from "../../hooks/useModalDialog";

export type ModalVariant = "center" | "sheet" | "fullscreen";

interface ModalProps {
    open: boolean;
    onClose: () => void;
    variant?: ModalVariant;
    label?: string;
    labelledBy?: string;
    describedBy?: string;
    zClassName?: string;
    layerClassName?: string;
    overlayClassName?: string;
    panelClassName?: string;
    onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
    children: ReactNode;
}

export default function Modal({
    open,
    onClose,
    variant = "center",
    label,
    labelledBy,
    describedBy,
    zClassName = "z-50",
    layerClassName = "",
    overlayClassName = "bg-overlay/70 backdrop-blur-[2px]",
    panelClassName = "",
    onKeyDown,
    children,
}: ModalProps) {
    const { panelRef, layerRef } = useModalDialog(open, onClose);

    if (!open) return null;

    const dialogProps = {
        ref: panelRef,
        role: "dialog" as const,
        "aria-modal": true,
        "aria-label": labelledBy ? undefined : label,
        "aria-labelledby": labelledBy,
        "aria-describedby": describedBy,
        onKeyDown,
        tabIndex: -1,
    };

    if (variant === "sheet") {
        return createPortal(
            <div
                ref={layerRef}
                className={`fixed inset-0 ${zClassName} lg:hidden ${layerClassName}`}
            >
                <div
                    aria-hidden="true"
                    onClick={onClose}
                    className="absolute inset-0 bg-overlay/60"
                />
                <div
                    {...dialogProps}
                    className={`absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col outline-none ${panelClassName}`}
                >
                    {children}
                </div>
            </div>,
            document.body,
        );
    }

    if (variant === "fullscreen") {
        return createPortal(
            <div
                ref={layerRef}
                className={`fixed inset-0 ${zClassName} ${layerClassName}`}
            >
                <div
                    {...dialogProps}
                    className={`flex h-full w-full flex-col outline-none ${panelClassName}`}
                >
                    {children}
                </div>
            </div>,
            document.body,
        );
    }

    return createPortal(
        <div
            ref={layerRef}
            className={`fixed inset-0 ${zClassName} flex items-center justify-center p-4 ${overlayClassName} ${layerClassName}`}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                {...dialogProps}
                className={`relative flex flex-col outline-none ${panelClassName}`}
            >
                {children}
            </div>
        </div>,
        document.body,
    );
}
