import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LocalizedLink from "../ui/LocalizedLink";
import LanguageSelector from "../ui/LanguageSelector";

interface AuthLayoutProps {
    children: ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
    const { t } = useTranslation("common");

    return (
        <div className="auth-dark relative flex min-h-dvh-fallback flex-col justify-between overflow-x-hidden text-zinc-100 selection:bg-emerald-500 selection:text-white">
            <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
                <div className="auth-dot-matrix absolute inset-0 opacity-70" />
                <div className="auth-radial-glow absolute inset-0" />
                <div className="auth-radial-glow-right absolute inset-0" />
            </div>

            <header className="relative z-10 w-full px-6 py-6 lg:px-12">
                <div className="mx-auto flex w-full max-w-7xl items-center justify-between">
                    <LocalizedLink
                        to="/"
                        className="flex items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                        <img
                            src="/logo-192.webp"
                            width={192}
                            height={163}
                            alt=""
                            className="h-9 w-auto object-contain"
                        />
                        <div className="flex items-baseline gap-1">
                            <span className="text-xl font-bold tracking-tight text-white">
                                Convo<span className="text-emerald-400 font-extrabold">Talk</span>
                            </span>
                            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        </div>
                    </LocalizedLink>
                    <LanguageSelector tone="dark" />
                </div>
            </header>

            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 lg:px-12">
                {children}
            </main>

            <footer className="relative z-10 w-full border-t border-white/5 px-6 py-6">
                <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-4 text-xs text-zinc-500 sm:flex-row">
                    <p>{t("common:footer.rights", { year: 2026 })}</p>
                    <div className="flex items-center gap-6">
                        <LocalizedLink
                            className="transition-colors hover:text-zinc-300"
                            to="/privacy"
                        >
                            {t("common:footer.privacy")}
                        </LocalizedLink>
                        <LocalizedLink
                            className="transition-colors hover:text-zinc-300"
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