import { useEffect, useId, useRef, useState } from "react";
import LocalizedLink from "../ui/LocalizedLink";
import { useTranslation } from "react-i18next";
import LanguageSelector from "../ui/LanguageSelector";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../ui/buttonStyles";

const NAV_LINKS = [
    { to: "/features", labelKey: "nav.features" },
    { to: "/how-it-works", labelKey: "nav.howItWorks" },
    { to: "/security", labelKey: "nav.security" },
    { to: "/architecture", labelKey: "nav.architecture" },
];

export default function SiteNavbar() {
    const { t } = useTranslation("home");
    const [menuOpen, setMenuOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const menuId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const update = () => setScrolled(window.scrollY > 40);
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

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

    const handleNavClick = () => setMenuOpen(false);

    return (
        <nav
            className={`fixed top-0 left-0 w-full z-50 border-b transition duration-300 ${
                scrolled
                    ? "glass-card border-outline-variant/60 bg-background/90 shadow-lg shadow-black/30"
                    : "glass-card border-outline-variant/40 bg-background/75"
            }`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                <LocalizedLink
                    to="/"
                    className={`flex items-center gap-2 shrink-0 group rounded-lg ${focusRingClasses}`}
                >
                    <img
                        src="/logo-192.webp"
                        width={192}
                        height={163}
                        alt="ConvoTalk"
                        className="h-8 w-auto object-contain group-hover:scale-105 transition-transform"
                    />
                    <span className="hidden sm:inline text-xl font-bold text-primary tracking-tight font-hanken whitespace-nowrap">
                        ConvoTalk
                    </span>
                </LocalizedLink>

                <div className="hidden lg:flex items-center gap-7">
                    {NAV_LINKS.map((link) => (
                        <LocalizedLink
                            key={link.to}
                            to={link.to}
                            className={`whitespace-nowrap rounded-sm text-sm font-medium text-on-surface-variant transition-colors hover:text-primary ${focusRingClasses}`}
                        >
                            {t(link.labelKey)}
                        </LocalizedLink>
                    ))}
                </div>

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

            {menuOpen && (
                <div
                    id={menuId}
                    className="border-t border-outline-variant/40 bg-background/95 backdrop-blur-xl lg:hidden"
                >
                    <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col gap-3">
                        {NAV_LINKS.map((link) => (
                            <LocalizedLink
                                key={link.to}
                                to={link.to}
                                onClick={handleNavClick}
                                className={`rounded-sm py-1 text-sm font-medium text-on-surface-variant transition-colors hover:text-primary ${focusRingClasses}`}
                            >
                                {t(link.labelKey)}
                            </LocalizedLink>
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