import { useEffect, useId, useRef } from "react";
import { registerModal } from "../lib/modalManager";

export function useModalDialog(open: boolean, onClose: () => void) {
    const panelRef = useRef<HTMLDivElement>(null);
    const layerRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const id = useId();

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!open) return;
        return registerModal({
            id,
            getPanel: () => panelRef.current,
            getLayer: () => layerRef.current,
            onEscape: () => onCloseRef.current(),
        });
    }, [id, open]);

    return { panelRef, layerRef };
}
