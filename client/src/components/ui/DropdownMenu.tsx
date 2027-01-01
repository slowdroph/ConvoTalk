import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import type {
    KeyboardEvent as ReactKeyboardEvent,
    MouseEventHandler,
    ReactNode,
    Ref,
} from "react";

interface DropdownTriggerProps {
    ref: Ref<HTMLButtonElement>;
    onClick: MouseEventHandler;
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
    "aria-haspopup": "menu";
    "aria-expanded": boolean;
    "aria-controls": string;
}

interface DropdownMenuProps {
    trigger: (props: DropdownTriggerProps) => ReactNode;
    children: ReactNode;
    align?: "left" | "right";
    className?: string;
    onClose?: () => void;
}

interface MenuPosition {
    top: number;
    left: number;
}

const VIEWPORT_MARGIN = 12;
const TRIGGER_OFFSET = 8;
const MENU_ITEM_SELECTOR = [
    '[role="menuitem"]:not([disabled]):not([hidden])',
    '[role="menuitemradio"]:not([disabled]):not([hidden])',
    '[role="menuitemcheckbox"]:not([disabled]):not([hidden])',
].join(",");

function getMenuItems(panel: HTMLElement | null) {
    if (!panel) return [];
    return Array.from(
        panel.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR),
    ).filter((item) => {
        let node: HTMLElement | null = item;
        while (node && node !== panel) {
            const style = window.getComputedStyle(node);
            if (
                node.hasAttribute("hidden") ||
                style.display === "none" ||
                style.visibility === "hidden"
            ) {
                return false;
            }
            node = node.parentElement;
        }
        return true;
    });
}

export default function DropdownMenu({
    trigger,
    children,
    align = "right",
    className = "",
    onClose,
}: DropdownMenuProps) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState<MenuPosition | null>(null);
    const [modalContainer, setModalContainer] = useState<HTMLElement | null>(
        null,
    );
    const anchorRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const focusOnOpenRef = useRef<"first" | "last" | null>(null);
    const panelId = useId();

    const updatePosition = useCallback(() => {
        const anchor = anchorRef.current;
        const panel = panelRef.current;
        if (!anchor || !panel) return;

        const anchorRect = anchor.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const { width, height } = panelRect;
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const maxLeft = Math.max(
            VIEWPORT_MARGIN,
            viewportWidth - width - VIEWPORT_MARGIN,
        );
        const maxTop = Math.max(
            VIEWPORT_MARGIN,
            viewportHeight - height - VIEWPORT_MARGIN,
        );

        let left =
            align === "left" ? anchorRect.left : anchorRect.right - width;
        left = Math.min(Math.max(VIEWPORT_MARGIN, left), maxLeft);

        let top = anchorRect.bottom + TRIGGER_OFFSET;
        if (top + height > viewportHeight - VIEWPORT_MARGIN) {
            const above = anchorRect.top - height - TRIGGER_OFFSET;
            top =
                above >= VIEWPORT_MARGIN
                    ? above
                    : Math.min(Math.max(VIEWPORT_MARGIN, top), maxTop);
        }
        top = Math.min(Math.max(VIEWPORT_MARGIN, top), maxTop);

        if (
            panel.parentElement &&
            panel.parentElement !== document.body &&
            panel.offsetParent instanceof HTMLElement
        ) {
            const offsetParent = panel.offsetParent;
            const parentRect = offsetParent.getBoundingClientRect();
            left -=
                parentRect.left +
                offsetParent.clientLeft -
                offsetParent.scrollLeft;
            top -=
                parentRect.top +
                offsetParent.clientTop -
                offsetParent.scrollTop;
        }

        setPosition((current) =>
            current && current.top === top && current.left === left
                ? current
                : { top, left },
        );
    }, [align]);

    const focusItem = useCallback((index: number) => {
        const items = getMenuItems(panelRef.current);
        const panel = panelRef.current;
        if (!panel) return;
        if (items.length === 0) {
            panel.focus({ preventScroll: true });
            return;
        }
        const target = ((index % items.length) + items.length) % items.length;
        items[target]?.focus({ preventScroll: true });
    }, []);

    const focusRelativeItem = useCallback(
        (delta: number) => {
            const items = getMenuItems(panelRef.current);
            if (items.length === 0) {
                panelRef.current?.focus({ preventScroll: true });
                return;
            }
            const activeIndex = items.indexOf(
                document.activeElement as HTMLElement,
            );
            const nextIndex =
                activeIndex === -1
                    ? delta > 0
                        ? 0
                        : items.length - 1
                    : activeIndex + delta;
            focusItem(nextIndex);
        },
        [focusItem],
    );

    const closeMenu = useCallback(() => {
        setOpen(false);
        setPosition(null);
        onClose?.();
        triggerRef.current?.focus({ preventScroll: true });
    }, [onClose]);

    useLayoutEffect(() => {
        if (!open) return;
        updatePosition();
    }, [open, updatePosition]);

    useEffect(() => {
        if (!open || !position || !focusOnOpenRef.current) return;
        const target = focusOnOpenRef.current;
        focusOnOpenRef.current = null;
        const items = getMenuItems(panelRef.current);
        if (items.length === 0) {
            panelRef.current?.focus({ preventScroll: true });
            return;
        }
        focusItem(target === "last" ? items.length - 1 : 0);
    }, [open, position, focusItem]);

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (
                anchorRef.current?.contains(target) ||
                panelRef.current?.contains(target)
            ) {
                return;
            }
            setOpen(false);
            setPosition(null);
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
                setPosition(null);
                triggerRef.current?.focus({ preventScroll: true });
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        window.addEventListener("resize", updatePosition);
        document.addEventListener("scroll", updatePosition, true);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("resize", updatePosition);
            document.removeEventListener("scroll", updatePosition, true);
        };
    }, [open, updatePosition]);

    const openMenu = (focus: "first" | "last") => {
        focusOnOpenRef.current = focus;
        setModalContainer(
            triggerRef.current?.closest<HTMLElement>(
                '[role="dialog"][aria-modal="true"]',
            ) ?? null,
        );
        setPosition(null);
        setOpen(true);
    };

    const toggle = () => {
        if (open) {
            setOpen(false);
            setPosition(null);
            return;
        }
        openMenu("first");
    };

    const handleTriggerKeyDown = (
        event: ReactKeyboardEvent<HTMLButtonElement>,
    ) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) {
                openMenu("first");
            } else {
                focusItem(0);
            }
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
                openMenu("last");
            } else {
                focusRelativeItem(-1);
            }
        }
    };

    const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            focusRelativeItem(1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            focusRelativeItem(-1);
        } else if (event.key === "Home") {
            event.preventDefault();
            focusItem(0);
        } else if (event.key === "End") {
            event.preventDefault();
            focusItem(-1);
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
        } else if (event.key === "Tab") {
            event.preventDefault();
            closeMenu();
        }
    };

    const portalTarget =
        typeof document !== "undefined"
            ? modalContainer ?? document.body
            : null;

    return (
        <div ref={anchorRef} className="relative flex items-center">
            {trigger({
                ref: triggerRef,
                onClick: toggle,
                onKeyDown: handleTriggerKeyDown,
                "aria-haspopup": "menu",
                "aria-expanded": open,
                "aria-controls": panelId,
            })}
            {open &&
                typeof document !== "undefined" &&
                portalTarget &&
                createPortal(
                    <div
                        ref={panelRef}
                        id={panelId}
                        role="menu"
                        aria-orientation="vertical"
                        tabIndex={-1}
                        onClick={closeMenu}
                        onKeyDown={handleMenuKeyDown}
                        style={{
                            top: position?.top ?? 0,
                            left: position?.left ?? 0,
                            visibility: position ? "visible" : "hidden",
                        }}
                        className={`${
                            modalContainer ? "absolute" : "fixed"
                        } z-[100] w-64 max-w-[calc(100vw-1.5rem)] max-h-[70vh] overflow-y-auto custom-scrollbar rounded-2xl border border-outline-variant bg-surface-container-high/95 shadow-2xl backdrop-blur-md p-1.5 animate-popIn outline-none transition-none ${className}`}
                    >
                        {children}
                    </div>,
                    portalTarget,
                )}
        </div>
    );
}
