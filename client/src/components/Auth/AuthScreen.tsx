import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import AuthLayout from "./AuthLayout";
import AuthTabs from "./AuthTabs";
import { authCardClasses } from "./authStyles";
import ChatMockup from "../ui/ChatMockup";

interface AuthScreenProps {
    mode: "login" | "register";
    children: ReactNode;
}

export default function AuthScreen({ mode, children }: AuthScreenProps) {
    const { t } = useTranslation("auth");

    return (
        <AuthLayout
            headerExtra={
                <div className="hidden items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low/80 px-3 py-1.5 text-xs font-medium text-primary backdrop-blur-md sm:flex">
                    <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                    </span>
                    <span>{t("login.networkStatus")}</span>
                </div>
            }
        >
            <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
                <section
                    aria-label={t("login.productAria")}
                    className="sr-only flex-col justify-center space-y-8 lg:not-sr-only lg:col-span-7 lg:flex"
                >
                    <div className="max-w-xl space-y-4">
                        <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-on-surface sm:text-4xl lg:text-5xl">
                            {t("login.heroTitleLine1")}
                            <br />
                            <span className="bg-linear-to-r from-accent-gradient-from via-accent-gradient-via to-accent-gradient-to bg-clip-text text-transparent">
                                {t("login.heroTitleLine2")}
                            </span>
                        </h1>
                        <p className="text-base leading-relaxed font-normal text-on-surface-variant sm:text-lg">
                            {t("login.heroSubtitle")}
                        </p>
                    </div>
                    <div className="animate-fadeInUp animation-delay-300">
                        <ChatMockup />
                    </div>
                </section>

                <section
                    aria-label={t("login.formAria")}
                    className="flex w-full justify-center lg:col-span-5"
                >
                    <div className={`max-w-md ${authCardClasses}`}>
                        <AuthTabs active={mode} />
                        {children}
                    </div>
                </section>
            </div>
        </AuthLayout>
    );
}
