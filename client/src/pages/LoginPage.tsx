import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AuthLayout from "../components/Auth/AuthLayout";
import LoginForm from "../components/Auth/LoginForm";
import RegisterForm from "../components/Auth/RegisterForm";
import AuthTabs from "../components/Auth/AuthTabs";
import { authCardClasses, authLinkClasses } from "../components/Auth/authStyles";
import ChatMockup from "../components/ui/ChatMockup";
import SEO from "../components/SEO";

export default function LoginPage() {
    const { t } = useTranslation(["auth", "common"]);
    const [searchParams] = useSearchParams();
    const [isLogin, setIsLogin] = useState(() => {
        return searchParams.get("mode") !== "register";
    });

    return (
        <>
            <SEO
                title={t("auth:login.seoTitle")}
                description={t("auth:login.seoDescription")}
                canonical="/login"
            />
            <AuthLayout
                headerExtra={
                    <div className="hidden items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low/80 px-3 py-1.5 text-xs font-medium text-primary backdrop-blur-md sm:flex">
                        <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                        </span>
                        <span>{t("auth:login.networkStatus")}</span>
                    </div>
                }
            >
                <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
                    <section
                        aria-label={t("auth:login.productAria")}
                        className="sr-only flex-col justify-center space-y-8 lg:not-sr-only lg:col-span-7 lg:flex"
                    >
                        <div className="max-w-xl space-y-4">
                            <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-on-surface sm:text-4xl lg:text-5xl">
                                {t("auth:login.heroTitleLine1")}
                                <br />
                                <span className="bg-linear-to-r from-accent-gradient-from via-accent-gradient-via to-accent-gradient-to bg-clip-text text-transparent">
                                    {t("auth:login.heroTitleLine2")}
                                </span>
                            </h1>
                            <p className="text-base leading-relaxed font-normal text-on-surface-variant sm:text-lg">
                                {t("auth:login.heroSubtitle")}
                            </p>
                        </div>
                        <div className="animate-fadeInUp animation-delay-300">
                            <ChatMockup />
                        </div>
                    </section>

                    <section
                        aria-label={t("auth:login.formAria")}
                        className="flex w-full justify-center lg:col-span-5"
                    >
                        <div className={`max-w-md ${authCardClasses}`}>
                            <AuthTabs
                                isLogin={isLogin}
                                onChange={setIsLogin}
                            />

                            <div className="mb-6 space-y-1.5">
                                <h2 className="text-2xl font-bold tracking-tight text-on-surface">
                                    {isLogin
                                        ? t("auth:login.heading")
                                        : t("auth:register.heading")}
                                </h2>
                                <p className="text-xs text-on-surface-variant sm:text-sm">
                                    {isLogin
                                        ? t("auth:login.subheading")
                                        : t("auth:register.subheading")}
                                </p>
                            </div>

                            <div
                                key={isLogin ? "login" : "register"}
                                className="animate-slideInRight"
                            >
                                {isLogin ? (
                                    <LoginForm />
                                ) : (
                                    <RegisterForm />
                                )}
                            </div>

                            <div className="mt-6 border-t border-outline-variant pt-5 text-center">
                                <p className="text-xs text-on-surface-variant">
                                    {isLogin ? (
                                        <>
                                            {t("auth:login.noAccount")}{" "}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setIsLogin(false)
                                                }
                                                className={`inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-semibold ${authLinkClasses}`}
                                            >
                                                {t("auth:login.registerLink")}
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            {t("auth:register.haveAccount")}{" "}
                                            <button
                                                type="button"
                                                onClick={() => setIsLogin(true)}
                                                className={`inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-semibold ${authLinkClasses}`}
                                            >
                                                {t("auth:register.loginLink")}
                                            </button>
                                        </>
                                    )}
                                </p>
                            </div>
                        </div>
                    </section>
                </div>
            </AuthLayout>
        </>
    );
}
