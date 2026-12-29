import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import LocalizedLink from "./ui/LocalizedLink";
import {
    focusRingClasses,
    primaryActionClasses,
} from "./ui/buttonStyles";

export default function NotFoundContent() {
    const { t } = useTranslation("common");
    const { user, loading } = useAuth();

    return (
        <div className="mx-auto flex w-full max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">
                {t("notFound.eyebrow")}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-on-surface">
                {t("notFound.heading")}
            </h1>
            <p className="mt-3 max-w-md text-on-surface-variant">
                {t("notFound.description")}
            </p>
            <div
                className="mt-8 flex min-h-12 flex-wrap items-center justify-center gap-3"
                aria-busy={loading || undefined}
            >
                {!loading &&
                    (user ? (
                        <>
                            <Link
                                to="/chat"
                                className={`inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${primaryActionClasses}`}
                            >
                                {t("notFound.chat")}
                            </Link>
                            <Link
                                to="/discover"
                                className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-outline px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:border-primary-border ${focusRingClasses}`}
                            >
                                {t("notFound.discover")}
                            </Link>
                        </>
                    ) : (
                        <>
                            <LocalizedLink
                                to="/"
                                className={`inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${primaryActionClasses}`}
                            >
                                {t("notFound.home")}
                            </LocalizedLink>
                            <LocalizedLink
                                to="/login"
                                className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-outline px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:border-primary-border ${focusRingClasses}`}
                            >
                                {t("notFound.signIn")}
                            </LocalizedLink>
                        </>
                    ))}
            </div>
        </div>
    );
}
