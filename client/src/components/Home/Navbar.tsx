import { useEffect, useId, useRef, useState } from "react";
import LocalizedLink from "../ui/LocalizedLink";
import { useTranslation } from "react-i18next";

import LanguageSelector from "../ui/LanguageSelector";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../ui/buttonStyles";

interface NavbarProps {
    activeSection: string;
    scrolled: boolean;
}

const NAV_LINKS = [
    { id: "recursos", labelKey: "nav.features" },
    { id: "como-funciona", labelKey: "nav.howItWorks" },
    { id: "seguranca", labelKey: "nav.security" },
    { id: "arquitetura", labelKey: "nav.architecture" },
];

export default function Navbar({ activeSection, scrolled }: NavbarProps) {
    const { t } = useTranslation("home");
    const [menuOpen, setMenuOpen] = useState(false);
    const menuId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);

    const handleNavClick = () => setMenuOpen(false);

    useEffect(() => {
        if (!menuOpen) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            setMenuOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [menuOpen]);

    return (
        <nav
            className={`fixed top-0 left-0 w-full z-50 border-b transition duration-300 ${
                scrolled
                    ? "glass-card border-outline-variant/60 bg-background/90 shadow-lg shadow-black/30"
                    : "glass-card border-outline-variant/40 bg-background/75"
            }`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                {/* Brand */}
                <LocalizedLink
                    to="/"
                    className={`flex items-center gap-2 shrink-0 group rounded-lg ${focusRingClasses}`}
                >
                    <img
                        src="/logo-192.webp" width={192} height={163}
                        alt="ConvoTalk"
                        className="h-8 w-auto object-contain group-hover:scale-105 transition-transform"
                    />
                    <span className="hidden sm:inline text-xl font-bold text-primary tracking-tight font-hanken whitespace-nowrap">
                        ConvoTalk
                    </span>
                </LocalizedLink>

                {/* Nav Links */}
                <div className="hidden lg:flex items-center gap-7">
                    {NAV_LINKS.map((link) => (
                        <a
                            key={link.id}
                            href={`#${link.id}`}
                            aria-current={
                                activeSection === link.id ? "true" : undefined
                            }
                            className={`whitespace-nowrap rounded-sm text-sm font-medium transition-colors ${focusRingClasses} ${
                                activeSection === link.id
                                    ? "text-primary font-semibold"
                                    : "text-on-surface-variant hover:text-primary"
                            }`}
                        >
                            {t(link.labelKey)}
                        </a>
                    ))}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <div className="hidden md:block">
                        <LanguageSelector tone="header" />
                    </div>
                    <LocalizedLink
                        to="/login"
                        className={`hidden sm:inline-block whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface ${focusRingClasses}`}
                    >
                        {t("nav.login")}
                    </LocalizedLink>
                    <LocalizedLink
                        to="/login?mode=register"
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold px-4 py-2 rounded-lg transition shadow-[0_0_15px_rgba(0,168,75,0.25)] hover:shadow-[0_0_20px_rgba(89,224,123,0.4)] ${primaryActionClasses}`}
                    >
                        {t("nav.register")}
                    </LocalizedLink>
                    <button
                        ref={triggerRef}
                        type="button"
                        onClick={() => setMenuOpen((v) => !v)}
                        className={`-mr-2 shrink-0 cursor-pointer rounded-lg p-2 text-on-surface-variant transition-colors hover:text-primary lg:hidden ${focusRingClasses}`}
                        aria-label={
                            menuOpen ? t("nav.closeMenu") : t("nav.openMenu")
                        }
                        aria-expanded={menuOpen}
                        aria-controls={menuId}
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-6 w-6"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            {menuOpen ? (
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

            {/* Mobile dropdown */}
            {menuOpen && (
                <div
                    id={menuId}
                    className="border-t border-outline-variant/40 bg-background/95 backdrop-blur-xl lg:hidden"
                >
                    <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col gap-3">
                        {NAV_LINKS.map((link) => (
                            <a
                                key={link.id}
                                href={`#${link.id}`}
                                onClick={handleNavClick}
                                aria-current={
                                    activeSection === link.id
                                        ? "true"
                                        : undefined
                                }
                                className={`rounded-sm py-1 text-sm font-medium transition-colors ${focusRingClasses} ${
                                    activeSection === link.id
                                        ? "text-primary font-semibold"
                                        : "text-on-surface-variant hover:text-primary"
                                }`}
                            >
                                {t(link.labelKey)}
                            </a>
                        ))}
                        <div className="border-t border-outline-variant/30 pt-3">
                            <LanguageSelector tone="header" align="left" />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <LocalizedLink
                                to="/login"
                                onClick={handleNavClick}
                                className={`whitespace-nowrap rounded-sm text-sm font-medium text-on-surface transition-colors hover:text-primary ${focusRingClasses}`}
                            >
                                {t("nav.login")}
                            </LocalizedLink>
                            <LocalizedLink
                                to="/login?mode=register"
                                onClick={handleNavClick}
                                className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold ${primaryActionClasses}`}
                            >
                                {t("nav.register")}
                            </LocalizedLink>
                        </div>
                    </div>
                </div>
            )}
        </nav>
    );
}
