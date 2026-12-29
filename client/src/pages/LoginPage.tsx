import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { DEFAULT_LANGUAGE } from "@shared/i18n";
import AuthScreen from "../components/Auth/AuthScreen";
import LoginForm from "../components/Auth/LoginForm";
import LocalizedLink from "../components/ui/LocalizedLink";
import { authLinkClasses } from "../components/Auth/authStyles";
import SEO from "../components/SEO";
import { languageFromPath, localizePath } from "../i18n/routing";

export default function LoginPage() {
    const { t } = useTranslation(["auth", "common"]);
    const [searchParams] = useSearchParams();
    const { pathname } = useLocation();

    if (searchParams.get("mode") === "register") {
        const language = languageFromPath(pathname) ?? DEFAULT_LANGUAGE;
        return <Navigate to={localizePath(language, "/register")} replace />;
    }

    return (
        <>
            <SEO
                title={t("auth:login.seoTitle")}
                description={t("auth:login.seoDescription")}
                canonical="/login"
            />
            <AuthScreen mode="login">
                <div className="mb-6 space-y-1.5">
                    <h2 className="text-2xl font-bold tracking-tight text-on-surface">
                        {t("auth:login.heading")}
                    </h2>
                    <p className="text-xs text-on-surface-variant sm:text-sm">
                        {t("auth:login.subheading")}
                    </p>
                </div>

                <div className="animate-slideInRight">
                    <LoginForm />
                </div>

                <div className="mt-6 border-t border-outline-variant pt-5 text-center">
                    <p className="text-xs text-on-surface-variant">
                        {t("auth:login.noAccount")}{" "}
                        <LocalizedLink
                            to="/register"
                            replace
                            className={`inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-semibold ${authLinkClasses}`}
                        >
                            {t("auth:login.registerLink")}
                        </LocalizedLink>
                    </p>
                </div>
            </AuthScreen>
        </>
    );
}
