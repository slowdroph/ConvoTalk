export interface ModalRegistration {
    id: string;
    getPanel: () => HTMLElement | null;
    getLayer: () => HTMLElement | null;
    onEscape: () => void;
}

interface ModalEntry extends ModalRegistration {
    returnFocus: HTMLElement | null;
}

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button",
    "input",
    "select",
    "textarea",
    "iframe",
    "object",
    "embed",
    "audio[controls]",
    "video[controls]",
    '[contenteditable]:not([contenteditable="false"])',
    "[tabindex]",
].join(",");

const NON_INERT_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "LINK",
    "META",
    "TEMPLATE",
    "NOSCRIPT",
]);

const modalStack: ModalEntry[] = [];
const managedInertElements = new Set<HTMLElement>();
let scrollLockCount = 0;
let savedBodyOverflow = "";
let hasSavedBodyOverflow = false;
let listenersAttached = false;
let redirectingFocus = false;

function isElementVisible(element: HTMLElement, boundary: HTMLElement) {
    let node: HTMLElement | null = element;
    while (node) {
        if (
            node.hasAttribute("hidden") ||
            node.hasAttribute("inert") ||
            node.getAttribute("aria-hidden") === "true"
        ) {
            return false;
        }
        const style = window.getComputedStyle(node);
        if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.visibility === "collapse"
        ) {
            return false;
        }
        if (node === boundary) break;
        node = node.parentElement;
    }
    return true;
}

function isFocusable(element: HTMLElement, boundary: HTMLElement) {
    if ("disabled" in element && (element as HTMLButtonElement).disabled) {
        return false;
    }
    if (element instanceof HTMLInputElement && element.type === "hidden") {
        return false;
    }
    if (element.closest("fieldset[disabled]")) return false;
    if (element.tabIndex < 0) return false;
    return isElementVisible(element, boundary);
}

function getFocusableElements(container: HTMLElement) {
    return Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((element) => isFocusable(element, container));
}

function findInitialFocus(panel: HTMLElement) {
    const explicit = Array.from(
        panel.querySelectorAll<HTMLElement>('[data-autofocus="true"]'),
    ).find((element) => isFocusable(element, panel));
    if (explicit) return explicit;

    const footer = panel.querySelector<HTMLElement>("[data-dialog-footer]");
    if (footer) {
        const footerFocusable = getFocusableElements(footer);
        if (footerFocusable.length > 0) return footerFocusable[0];
    }

    const panelFocusable = getFocusableElements(panel);
    if (panelFocusable.length > 0) return panelFocusable[0];

    return panel;
}

function focusElement(element: HTMLElement | null) {
    if (!element) return;
    element.focus({ preventScroll: true });
}

function collectInertElements(entry: ModalEntry) {
    const layer = entry.getLayer();
    if (!layer || !layer.isConnected) return null;

    const inertElements = new Set<HTMLElement>();
    let node: HTMLElement | null = layer;
    while (node && node !== document.body) {
        const parent: HTMLElement | null = node.parentElement;
        if (!parent) return null;
        for (const child of Array.from(parent.children)) {
            if (!(child instanceof HTMLElement)) continue;
            if (NON_INERT_TAGS.has(child.tagName)) continue;
            if (child === node) continue;
            inertElements.add(child);
        }
        node = parent;
    }
    if (node !== document.body) return null;
    return inertElements;
}

function syncInertState() {
    const collected =
        modalStack.length > 0
            ? collectInertElements(modalStack[modalStack.length - 1])
            : new Set<HTMLElement>();
    if (!collected) return;
    const shouldInert = collected;

    for (const element of Array.from(managedInertElements)) {
        if (shouldInert.has(element) && element.isConnected) continue;
        if (element.isConnected) element.removeAttribute("inert");
        managedInertElements.delete(element);
    }

    for (const element of shouldInert) {
        if (managedInertElements.has(element)) continue;
        if (element.hasAttribute("inert")) continue;
        element.setAttribute("inert", "");
        managedInertElements.add(element);
    }
}

function lockBodyScroll() {
    if (scrollLockCount === 0) {
        savedBodyOverflow = document.body.style.overflow;
        hasSavedBodyOverflow = true;
        document.body.style.overflow = "hidden";
    }
    scrollLockCount += 1;
}

function unlockBodyScroll() {
    if (scrollLockCount === 0) return;
    scrollLockCount -= 1;
    if (scrollLockCount === 0 && hasSavedBodyOverflow) {
        document.body.style.overflow = savedBodyOverflow;
        hasSavedBodyOverflow = false;
    }
}

function handleDocumentKeyDown(event: KeyboardEvent) {
    if (modalStack.length === 0) return;
    const top = modalStack[modalStack.length - 1];

    if (event.key === "Escape") {
        if (event.defaultPrevented) return;
        if (
            event.target instanceof Element &&
            event.target.closest('[role="menu"]')
        ) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        top.onEscape();
        return;
    }

    if (event.key !== "Tab") return;

    const panel = top.getPanel();
    if (!panel) return;

    const focusables = getFocusableElements(panel);
    if (focusables.length === 0) {
        event.preventDefault();
        focusElement(panel);
        return;
    }

    const active =
        document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (!active || !panel.contains(active)) {
        event.preventDefault();
        focusElement(event.shiftKey ? last : first);
        return;
    }

    if (focusables.length === 1) {
        event.preventDefault();
        focusElement(first);
        return;
    }

    if (!focusables.includes(active)) {
        event.preventDefault();
        focusElement(event.shiftKey ? last : first);
        return;
    }

    if (event.shiftKey && active === first) {
        event.preventDefault();
        focusElement(last);
        return;
    }

    if (!event.shiftKey && active === last) {
        event.preventDefault();
        focusElement(first);
    }
}

function handleDocumentFocusIn(event: FocusEvent) {
    if (redirectingFocus || modalStack.length === 0) return;
    const top = modalStack[modalStack.length - 1];
    const panel = top.getPanel();
    if (!panel) return;

    const target = event.target;
    if (target instanceof Node && panel.contains(target)) return;

    redirectingFocus = true;
    focusElement(findInitialFocus(panel));
    redirectingFocus = false;
}

function attachListeners() {
    if (listenersAttached) return;
    document.addEventListener("keydown", handleDocumentKeyDown, true);
    document.addEventListener("focusin", handleDocumentFocusIn);
    listenersAttached = true;
}

function detachListeners() {
    if (!listenersAttached) return;
    document.removeEventListener("keydown", handleDocumentKeyDown, true);
    document.removeEventListener("focusin", handleDocumentFocusIn);
    listenersAttached = false;
}

export function registerModal(registration: ModalRegistration) {
    const active = document.activeElement;
    const entry: ModalEntry = {
        ...registration,
        returnFocus:
            active instanceof HTMLElement && active !== document.body
                ? active
                : null,
    };

    modalStack.push(entry);
    attachListeners();
    lockBodyScroll();
    syncInertState();

    const panel = registration.getPanel();
    if (panel) focusElement(findInitialFocus(panel));

    let registered = true;
    return () => {
        if (!registered) return;
        registered = false;

        const index = modalStack.indexOf(entry);
        if (index === -1) return;
        const wasTopmost = index === modalStack.length - 1;
        modalStack.splice(index, 1);

        syncInertState();
        unlockBodyScroll();
        if (modalStack.length === 0) detachListeners();
        if (!wasTopmost) return;

        const returnTarget = entry.returnFocus;
        if (
            returnTarget &&
            returnTarget.isConnected &&
            !returnTarget.closest("[inert]")
        ) {
            focusElement(returnTarget);
            return;
        }

        const nextTop = modalStack[modalStack.length - 1];
        if (!nextTop) return;
        const nextPanel = nextTop.getPanel();
        if (nextPanel) focusElement(findInitialFocus(nextPanel));
    };
}
