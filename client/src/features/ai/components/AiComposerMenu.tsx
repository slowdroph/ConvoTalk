import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AiReplySuggestion } from "@shared/types";
import type { AssistantLoading } from "../hooks/useAssistant";
import { AI_ACTIONS, type AiActionId } from "../actions";
import { focusRingClasses } from "../../../components/ui/buttonStyles";
import ReplySuggestions from "./ReplySuggestions";

interface AiComposerMenuProps {
    loading: AssistantLoading;
    error: string | null;
    suggestions: AiReplySuggestion[];
    disabled?: boolean;
    onSuggest: (regenerate?: boolean) => void;
    onSummarize: () => void;
    onUseSuggestion: (text: string) => void;
    onClearError: () => void;
}

type MenuView = "menu" | "suggest";

function Spinner({ className = "" }: { className?: string }) {
    return (
        <span
            data-testid="ai-spinner"
            className={`inline-block rounded-full border-2 border-primary border-t-transparent animate-spin ${className}`}
            aria-hidden="true"
        />
    );
}

export default function AiComposerMenu({
    loading,
    error,
    suggestions,
    disabled = false,
    onSuggest,
    onSummarize,
    onUseSuggestion,
    onClearError,
}: AiComposerMenuProps) {
    const { t } = useTranslation("chat");
    const [open, setOpen] = useState(false);
    const [view, setView] = useState<MenuView>("menu");
    const wrapRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const initialFocusRef = useRef<"first" | "last">("first");
    const panelId = useId();

    const getMenuItems = useCallback(
        () =>
            Array.from(
                panelRef.current?.querySelectorAll<HTMLElement>(
                    '[role="menuitem"]:not([disabled]):not([hidden])',
                ) ?? [],
            ).filter((item) => {
                const panel = panelRef.current;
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
            }),
        [],
    );

    const focusMenuItem = useCallback(
        (index: number) => {
            const items = getMenuItems();
            if (items.length === 0) return;
            const target = ((index % items.length) + items.length) % items.length;
            items[target]?.focus({ preventScroll: true });
        },
        [getMenuItems],
    );

    useEffect(() => {
        if (!open) return;
        const panel = panelRef.current;
        if (!panel) return;
        if (view === "menu") {
            const items = getMenuItems();
            if (items.length === 0) return;
            const target =
                initialFocusRef.current === "last"
                    ? items.length - 1
                    : 0;
            initialFocusRef.current = "first";
            items[target]?.focus({ preventScroll: true });
            return;
        }
        panel
            .querySelector<HTMLElement>("button:not([disabled])")
            ?.focus({ preventScroll: true });
    }, [open, view, getMenuItems]);

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (e: PointerEvent) => {
            if (
                wrapRef.current &&
                !wrapRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
                setView("menu");
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            e.preventDefault();
            e.stopPropagation();
            if (view === "suggest") {
                setView("menu");
                return;
            }
            setOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown, true);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [open, view]);

    const close = (restoreFocus = false) => {
        setOpen(false);
        setView("menu");
        if (restoreFocus) {
            triggerRef.current?.focus({ preventScroll: true });
        }
    };

    const openMenu = (focus: "first" | "last" = "first") => {
        initialFocusRef.current = focus;
        setView("menu");
        setOpen(true);
        onClearError();
    };

    const toggle = () => {
        if (open) {
            close();
            return;
        }
        openMenu("first");
    };

    const runAction = (id: AiActionId) => {
        const action = AI_ACTIONS.find((item) => item.id === id);
        if (!action) return;

        onClearError();

        if (action.surface === "panel") {
            close();
            onSummarize();
            return;
        }

        setView("suggest");
        onSuggest();
    };

    const handleUseSuggestion = (text: string) => {
        onUseSuggestion(text);
        close();
    };

    const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (view !== "menu") return;
        const items = getMenuItems();
        const activeIndex = items.indexOf(
            document.activeElement as HTMLElement,
        );
        if (event.key === "ArrowDown") {
            event.preventDefault();
            focusMenuItem(activeIndex === -1 ? 0 : activeIndex + 1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            focusMenuItem(
                activeIndex === -1 ? items.length - 1 : activeIndex - 1,
            );
        } else if (event.key === "Home") {
            event.preventDefault();
            focusMenuItem(0);
        } else if (event.key === "End") {
            event.preventDefault();
            focusMenuItem(-1);
        } else if (event.key === "Tab") {
            event.preventDefault();
            close(true);
        }
    };

    return (
        <div ref={wrapRef} className="relative shrink-0">
            <button
                ref={triggerRef}
                type="button"
                onClick={toggle}
                onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                        event.preventDefault();
                        if (open) {
                            focusMenuItem(0);
                        } else {
                            openMenu("first");
                        }
                    } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        if (open) {
                            focusMenuItem(-1);
                        } else {
                            openMenu("last");
                        }
                    }
                }}
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={panelId}
                aria-label={t("ai.menuLabel")}
                title={t("ai.menuLabel")}
                className={`rounded-xl p-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClasses} ${
                    open
                        ? "bg-primary/10 text-primary"
                        : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
                }`}
            >
                {loading ? (
                    <Spinner className="h-4 w-4 sm:h-5 sm:w-5" />
                ) : (
                    <span className="block text-base leading-none sm:text-lg">
                        ✨
                    </span>
                )}
            </button>

            {open && (
                <div
                    ref={panelRef}
                    id={panelId}
                    onKeyDown={handleMenuKeyDown}
                    className="absolute bottom-full left-0 z-50 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-outline-variant bg-surface-container-high/95 text-on-surface shadow-2xl backdrop-blur-md"
                    role={view === "menu" ? "menu" : "dialog"}
                    aria-label={t("ai.menuLabel")}
                >
                    {view === "menu" ? (
                        <div className="p-1.5">
                            <p className="flex items-center gap-2 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                                <span className="text-primary">✨</span>
                                {t("ai.menuTitle")}
                            </p>
                            <div className="space-y-0.5">
                                {AI_ACTIONS.map((action) => (
                                    <button
                                        key={action.id}
                                        type="button"
                                        role="menuitem"
                                        onClick={() => runAction(action.id)}
                                        disabled={loading !== null}
                                        className={`group flex min-h-11 w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClasses}`}
                                    >
                                        <svg
                                            className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant transition-colors group-hover:text-primary"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={1.8}
                                                d={action.iconPath}
                                            />
                                        </svg>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-xs font-medium text-on-surface">
                                                {t(action.labelKey)}
                                            </span>
                                            <span className="block text-[11px] text-on-surface-variant">
                                                {t(action.descriptionKey)}
                                            </span>
                                        </span>
                                        {loading === action.id && (
                                            <Spinner className="mt-1 h-3.5 w-3.5 shrink-0" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div>
                            <div className="flex items-center gap-1 border-b border-outline-variant px-2 py-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setView("menu");
                                        onClearError();
                                    }}
                                    className={`rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
                                    aria-label={t("ai.backAria")}
                                    title={t("ai.back")}
                                >
                                    <svg
                                        className="h-4 w-4"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M15 19l-7-7 7-7"
                                        />
                                    </svg>
                                </button>
                                <p className="flex-1 text-xs font-semibold">
                                    {t("ai.suggestionsTitle")}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClearError();
                                        onSuggest(true);
                                    }}
                                    disabled={loading === "suggest"}
                                    className={`rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50 ${focusRingClasses}`}
                                    aria-label={t("ai.regenerateAria")}
                                    title={t("ai.regenerateTitle")}
                                >
                                    {loading === "suggest" ? (
                                        <Spinner className="h-4 w-4" />
                                    ) : (
                                        <svg
                                            className="h-4 w-4"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                                            />
                                        </svg>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => close(true)}
                                    className={`rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
                                    aria-label={t("ai.closeAria")}
                                    title={t("ai.closeTitle")}
                                >
                                    <svg
                                        className="h-4 w-4"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M6 18L18 6M6 6l12 12"
                                        />
                                    </svg>
                                </button>
                            </div>

                            <div className="custom-scrollbar max-h-[45vh] overflow-y-auto p-2">
                                {loading === "suggest" && (
                                    <div className="flex items-center justify-center py-8">
                                        <Spinner className="h-6 w-6" />
                                    </div>
                                )}

                                {loading !== "suggest" && error && (
                                    <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                                        {error}
                                    </div>
                                )}

                                {loading !== "suggest" &&
                                    !error &&
                                    suggestions.length > 0 && (
                                        <ReplySuggestions
                                            suggestions={suggestions}
                                            onUse={handleUseSuggestion}
                                        />
                                    )}

                                {loading !== "suggest" &&
                                    !error &&
                                    suggestions.length === 0 && (
                                        <p className="py-6 text-center text-xs text-on-surface-variant">
                                            {t("ai.emptySuggestions")}
                                        </p>
                                    )}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
