import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LocalizedLink from "../ui/LocalizedLink";
import LanguageSelector from "../ui/LanguageSelector";

interface AuthLayoutProps {
    children: ReactNode;
    headerExtra?: ReactNode;
}

export default function AuthLayout({ children, headerExtra }: AuthLayoutProps) {
    const { t } = useTranslation("common");

    return (
        <div className="auth-shell relative flex min-h-dvh-fallback flex-col justify-between overflow-x-hidden bg-background text-on-surface selection:bg-primary selection:text-on-primary">
            <div
                className="pointer-events-none fixed inset-0 z-0"
                aria-hidden="true"
            >
                <div className="auth-dot-matrix absolute inset-0 opacity-70" />
                <div className="auth-radial-glow absolute inset-0" />
                <div className="auth-radial-glow-right absolute inset-0" />
            </div>

            <header className="relative z-10 w-full px-6 py-6 lg:px-12">
                <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3">
                    <LocalizedLink
                        to="/"
                        className="flex min-h-11 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus-ring"
                    >
                        <img
                            src="/logo-192.webp"
                            width={192}
                            height={163}
                            alt=""
                            className="h-9 w-auto object-contain"
                        />
                        <div className="flex items-baseline gap-1">
                            <span className="text-xl font-bold tracking-tight text-on-surface">
                                Convo
                                <span className="font-extrabold text-primary">
                                    Talk
                                </span>
                            </span>
                            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                        </div>
                    </LocalizedLink>
                    <div className="flex items-center gap-2">
                        <LanguageSelector tone="auth" />
                        {headerExtra}
                    </div>
                </div>
            </header>

            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 lg:px-12">
                {children}
            </main>

            <footer className="relative z-10 w-full border-t border-outline-variant px-6 py-6">
                <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-4 text-xs text-on-surface-variant sm:flex-row">
                    <p>{t("common:footer.rights", { year: 2026 })}</p>
                    <div className="flex items-center gap-6">
                        <LocalizedLink
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm px-1 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                            to="/privacy"
                        >
                            {t("common:footer.privacy")}
                        </LocalizedLink>
                        <LocalizedLink
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm px-1 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                            to="/terms"
                        >
                            {t("common:footer.terms")}
                        </LocalizedLink>
                    </div>
                </div>
            </footer>
        </div>
    );
}
