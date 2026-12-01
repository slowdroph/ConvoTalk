import { useTranslation } from "react-i18next";
import LocalizedLink from "../ui/LocalizedLink";

interface SiteFooterProps {
    variant?: "home" | "page";
}

export default function SiteFooter({ variant = "home" }: SiteFooterProps) {
    const { t } = useTranslation("home");
    const isPage = variant === "page";

    return (
        <footer className="w-full bg-surface-container-low border-t border-outline-variant/60 pt-16 pb-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-outline-variant/40">
                    <div className="lg:col-span-2 space-y-4">
                        <LocalizedLink
                            to="/"
                            className="flex items-center gap-2 w-fit"
                        >
                            <img
                                src="/logo-192.webp"
                                width={192}
                                height={163}
                                alt="ConvoTalk"
                                className="h-7 w-auto object-contain"
                            />
                            <span className="text-xl font-bold text-primary tracking-tight font-hanken">
                                ConvoTalk
                            </span>
                        </LocalizedLink>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed max-w-sm">
                            {t("footer.tagline")}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-primary font-medium">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            <span>{t("footer.systems")}</span>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                            {t("footer.product")}
                        </h2>
                        <ul className="space-y-2 text-xs sm:text-sm text-on-surface-variant">
                            <li>
                                {isPage ? (
                                    <LocalizedLink
                                        className="hover:text-primary transition-colors"
                                        to="/features"
                                    >
                                        {t("nav.features")}
                                    </LocalizedLink>
                                ) : (
                                    <a
                                        className="hover:text-primary transition-colors"
                                        href="#recursos"
                                    >
                                        {t("nav.features")}
                                    </a>
                                )}
                            </li>
                        </ul>
                    </div>

                    <div className="space-y-3">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                            {t("footer.platform")}
                        </h2>
                        <ul className="space-y-2 text-xs sm:text-sm text-on-surface-variant">
                            <li>
                                {isPage ? (
                                    <LocalizedLink
                                        className="hover:text-primary transition-colors"
                                        to="/how-it-works"
                                    >
                                        {t("nav.howItWorks")}
                                    </LocalizedLink>
                                ) : (
                                    <a
                                        className="hover:text-primary transition-colors"
                                        href="#como-funciona"
                                    >
                                        {t("nav.howItWorks")}
                                    </a>
                                )}
                            </li>
                            <li>
                                {isPage ? (
                                    <LocalizedLink
                                        className="hover:text-primary transition-colors"
                                        to="/architecture"
                                    >
                                        {t("nav.architecture")}
                                    </LocalizedLink>
                                ) : (
                                    <a
                                        className="hover:text-primary transition-colors"
                                        href="#arquitetura"
                                    >
                                        {t("nav.architecture")}
                                    </a>
                                )}
                            </li>
                            <li>
                                {isPage ? (
                                    <LocalizedLink
                                        className="hover:text-primary transition-colors"
                                        to="/security"
                                    >
                                        {t("nav.security")}
                                    </LocalizedLink>
                                ) : (
                                    <a
                                        className="hover:text-primary transition-colors"
                                        href="#seguranca"
                                    >
                                        {t("nav.security")}
                                    </a>
                                )}
                            </li>
                        </ul>
                    </div>

                    <div className="space-y-3">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                            {t("footer.legal")}
                        </h2>
                        <ul className="space-y-2 text-xs sm:text-sm text-on-surface-variant">
                            <li>
                                <LocalizedLink
                                    className="hover:text-primary transition-colors"
                                    to="/privacy"
                                >
                                    {t("footer.privacy")}
                                </LocalizedLink>
                            </li>
                            <li>
                                <LocalizedLink
                                    className="hover:text-primary transition-colors"
                                    to="/terms"
                                >
                                    {t("footer.terms")}
                                </LocalizedLink>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-on-surface-variant">
                    <p>
                        {t("footer.rights", {
                            year: new Date().getFullYear(),
                        })}
                    </p>
                    <p className="flex items-center gap-2">
                        <span>{t("footer.builtWith")}</span>
                        <span className="text-primary font-semibold">
                            Socket.IO
                        </span>
                        <span>{t("footer.and")}</span>
                        <span className="text-primary font-semibold">
                            WebRTC
                        </span>
                    </p>
                </div>
            </div>
        </footer>
    );
}
