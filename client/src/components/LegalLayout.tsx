import { useEffect, useId, useRef, useState } from "react";
import LocalizedLink from "./ui/LocalizedLink";
import {
    focusRingClasses,
    primaryActionClasses,
} from "./ui/buttonStyles";
import { useTranslation } from "react-i18next";

import LanguageSelector from "./ui/LanguageSelector";

interface LegalLayoutProps {
    title: string;
    lastUpdated?: string;
    children: React.ReactNode;
}

export default function LegalLayout({
    title,
    lastUpdated,
    children,
}: LegalLayoutProps) {
    const { t } = useTranslation("legal");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const menuId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!mobileMenuOpen) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            setMobileMenuOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [mobileMenuOpen]);

    return (
        <div className="bg-background text-on-surface font-hanken antialiased flex flex-col min-h-dvh-fallback">
            <header className="fixed top-0 left-0 w-full z-50 bg-background">
                <div className="flex justify-between items-center px-4 h-16 border-b border-surface-container-high">
                    <LocalizedLink
                        to="/"
                        className={`flex items-center gap-2 rounded-lg ${focusRingClasses}`}
                    >
                        <img
                            src="/logo-192.webp" width={192} height={163}
                            alt="ConvoTalk"
                            className="h-8 w-auto object-contain"
                        />
                        <span className="text-xl font-bold text-primary tracking-tight font-hanken">
                            ConvoTalk
                        </span>
                    </LocalizedLink>
                    <nav className="hidden md:flex items-center gap-8">
                        <LocalizedLink
                            to="/features"
                            className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                        >
                            {t("layout.features")}
                        </LocalizedLink>
                        <LocalizedLink
                            to="/how-it-works"
                            className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                        >
                            {t("layout.howItWorks")}
                        </LocalizedLink>
                        <LocalizedLink
                            to="/architecture"
                            className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                        >
                            {t("layout.architecture")}
                        </LocalizedLink>
                        <LocalizedLink
                            to="/security"
                            className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                        >
                            {t("layout.security")}
                        </LocalizedLink>
                    </nav>
                    <div className="flex items-center gap-3">
                        <div className="hidden md:block">
                            <LanguageSelector tone="header" />
                        </div>
                        <LocalizedLink
                            to="/login"
                            className={`hidden rounded-lg px-3 py-2 text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary md:block ${focusRingClasses}`}
                        >
                            {t("layout.login")}
                        </LocalizedLink>
                        <LocalizedLink
                            to="/login?mode=register"
                            className={`text-[13px] font-geist leading-4.5 tracking-[0.02em] font-medium rounded px-4 py-2 transition-colors ${primaryActionClasses}`}
                        >
                            {t("layout.register")}
                        </LocalizedLink>
                        <button
                            ref={triggerRef}
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            className={`-mr-2 rounded-lg p-2 text-on-surface-variant transition-colors hover:text-primary md:hidden ${focusRingClasses}`}
                            aria-label={
                                mobileMenuOpen
                                    ? t("layout.closeMenu")
                                    : t("layout.openMenu")
                            }
                            aria-expanded={mobileMenuOpen}
                            aria-controls={menuId}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-6 w-6"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                {mobileMenuOpen ? (
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M6 18L18 6M6 6l12 12"
                                    />
                                ) : (
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M4 6h16M4 12h16M4 18h16"
                                    />
                                )}
                            </svg>
                        </button>
                    </div>
                </div>
                {mobileMenuOpen && (
                    <div
                        id={menuId}
                        className="border-b border-surface-container-high bg-background md:hidden"
                    >
                        <nav className="px-4 py-4 flex flex-col gap-4">
                            <LocalizedLink
                                to="/features"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                            >
                                {t("layout.features")}
                            </LocalizedLink>
                            <LocalizedLink
                                to="/how-it-works"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                            >
                                {t("layout.howItWorks")}
                            </LocalizedLink>
                            <LocalizedLink
                                to="/architecture"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                            >
                                {t("layout.architecture")}
                            </LocalizedLink>
                            <LocalizedLink
                                to="/security"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                            >
                                {t("layout.security")}
                            </LocalizedLink>
                            <div className="border-t border-outline-variant/40 pt-3">
                                <LanguageSelector
                                    tone="header"
                                    align="left"
                                />
                            </div>
                            <LocalizedLink
                                to="/login"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`rounded-sm text-[13px] font-geist font-medium leading-4.5 tracking-[0.02em] text-on-surface-variant transition-colors duration-200 hover:text-primary ${focusRingClasses}`}
                            >
                                {t("layout.login")}
                            </LocalizedLink>
                            <LocalizedLink
                                to="/login?mode=register"
                                onClick={() => setMobileMenuOpen(false)}
                                className={`text-[13px] font-geist leading-4.5 tracking-[0.02em] font-medium rounded px-4 py-2 transition-colors ${primaryActionClasses}`}
                            >
                                {t("layout.register")}
                            </LocalizedLink>
                        </nav>
                    </div>
                )}
            </header>

            <main className="grow pt-32 pb-24 px-4">
                <article className="max-w-3xl mx-auto">
                    <header className="mb-12 border-b border-outline-variant pb-8">
                        <h1 className="text-2xl md:text-3xl leading-8 md:leading-9 font-bold text-primary mb-1">
                            {title}
                        </h1>
                        {lastUpdated && (
                            <p className="text-[13px] font-geist leading-4.5 tracking-[0.02em] font-medium text-on-surface-variant">
                                {t("layout.lastUpdated", { date: lastUpdated })}
                            </p>
                        )}
                    </header>
                    {children}
                </article>
            </main>

            <footer className="bg-surface-container-low w-full py-12 px-4 border-t border-outline-variant">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="flex flex-col items-center md:items-start gap-2">
                        <span className="text-xl leading-7 font-semibold text-on-surface font-hanken">
                            ConvoTalk
                        </span>
                        <span className="text-sm leading-5 text-on-surface-variant">
                            {t("layout.rights", {
                                year: new Date().getFullYear(),
                            })}
                        </span>
                    </div>
                    <nav className="flex flex-wrap justify-center gap-6">
                        <LocalizedLink
                            to="/privacy"
                            className="text-xs leading-4 tracking-wider text-primary font-bold hover:text-on-surface transition-colors"
                        >
                            {t("layout.privacy")}
                        </LocalizedLink>
                        <LocalizedLink
                            to="/terms"
                            className="text-xs leading-4 tracking-wider font-semibold text-primary hover:text-on-surface transition-colors"
                        >
                            {t("layout.terms")}
                        </LocalizedLink>
                    </nav>
                </div>
            </footer>
        </div>
    );
}

