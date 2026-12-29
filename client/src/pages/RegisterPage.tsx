import { useState } from "react";
import { useTranslation } from "react-i18next";
import AuthScreen from "../components/Auth/AuthScreen";
import RegisterForm from "../components/Auth/RegisterForm";
import LocalizedLink from "../components/ui/LocalizedLink";
import { authLinkClasses } from "../components/Auth/authStyles";
import SEO from "../components/SEO";

export default function RegisterPage() {
    const { t } = useTranslation(["auth", "common"]);
    const [terminal, setTerminal] = useState(false);

    return (
        <>
            <SEO
                title={t("auth:register.seoTitle")}
                description={t("auth:register.seoDescription")}
                canonical="/register"
            />
            <AuthScreen mode="register">
                {!terminal && (
                    <div className="mb-6 space-y-1.5">
                        <h2 className="text-2xl font-bold tracking-tight text-on-surface">
                            {t("auth:register.heading")}
                        </h2>
                        <p className="text-xs text-on-surface-variant sm:text-sm">
                            {t("auth:register.subheading")}
                        </p>
                    </div>
                )}

                <RegisterForm onTerminalChange={setTerminal} />

                {!terminal && (
                    <div className="mt-6 border-t border-outline-variant pt-5 text-center">
                        <p className="text-xs text-on-surface-variant">
                            {t("auth:register.haveAccount")}{" "}
                            <LocalizedLink
                                to="/login"
                                replace
                                className={`inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-semibold ${authLinkClasses}`}
                            >
                                {t("auth:register.loginLink")}
                            </LocalizedLink>
                        </p>
                    </div>
                )}
            </AuthScreen>
        </>
    );
}
