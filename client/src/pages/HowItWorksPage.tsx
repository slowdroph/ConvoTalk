import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import SEO from "../components/SEO";
import SiteNavbar from "../components/Marketing/SiteNavbar";
import SiteFooter from "../components/Marketing/SiteFooter";
import SectionHeader from "../components/Home/SectionHeader";
import IconBadge from "../components/Home/IconBadge";
import Icon from "../components/ui/Icon";
import Reveal from "../components/ui/Reveal";
import BackToTop from "../components/Home/BackToTop";
import LocalizedLink from "../components/ui/LocalizedLink";
import { primaryGradientActionClasses } from "../components/ui/buttonStyles";

const STEPS = [
    "s1",
    "s2",
    "s3",
    "s4",
    "s5",
] as const;

const CONNECT = [
    { icon: "person_add", title: "friendsTitle", text: "friendsText" },
    { icon: "search", title: "discoverTitle", text: "discoverText" },
    { icon: "groups", title: "roomsTitle", text: "roomsText" },
] as const;

const ACCOUNT = [
    { icon: "devices", title: "sessionsTitle", text: "sessionsText" },
    { icon: "shield", title: "privacyTitle", text: "privacyText" },
    { icon: "person_off", title: "blockTitle", text: "blockText" },
    { icon: "logout", title: "deleteTitle", text: "deleteText" },
] as const;

export default function HowItWorksPage() {
    const { t } = useTranslation("howItWorks");
    const [showBackToTop, setShowBackToTop] = useState(false);

    useEffect(() => {
        const update = () => setShowBackToTop(window.scrollY > 400);
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

    const structuredData = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: t("seo.title"),
        description: t("seo.description"),
        step: STEPS.map((step, index) => ({
            "@type": "HowToStep",
            position: index + 1,
            name: t(`steps.${step}Title`),
            text: t(`steps.${step}Text`),
        })),
    });

    return (
        <div className="min-h-dvh-fallback bg-background text-on-surface antialiased selection:bg-primary selection:text-on-primary">
            <SEO
                title={t("seo.title")}
                description={t("seo.description")}
                canonical="/how-it-works"
            />
            <Helmet>
                <script type="application/ld+json">{structuredData}</script>
            </Helmet>

            <SiteNavbar />

            <section className="relative pt-32 pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden bg-grid-dots">
                <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-175 h-137.5 bg-primary-soft rounded-full blur-[140px] pointer-events-none" />
                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <Reveal>
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-primary-border bg-background-container-high/60 backdrop-blur text-xs font-medium text-on-surface mb-8 shadow-sm">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            <span className="text-on-surface-variant">
                                {t("hero.badge")}
                            </span>
                        </div>
                    </Reveal>
                    <Reveal delay={100}>
                        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-on-surface leading-[1.15]">
                            {t("hero.title")}{" "}
                            <span className="text-transparent bg-clip-text bg-linear-to-r from-accent-gradient-from via-accent-gradient-via to-accent-gradient-to">
                                {t("hero.titleHighlight")}
                            </span>
                        </h1>
                    </Reveal>
                    <Reveal delay={200}>
                        <p className="mt-6 text-lg sm:text-xl text-on-surface-variant max-w-2xl mx-auto leading-relaxed">
                            {t("hero.subtitle")}
                        </p>
                    </Reveal>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-background">
                <div className="max-w-3xl mx-auto">
                    <div className="text-center mb-16">
                        <Reveal>
                            <SectionHeader
                                badge={t("steps.badge")}
                                title={t("steps.title")}
                                subtitle={t("steps.subtitle")}
                            />
                        </Reveal>
                    </div>
                    <div className="relative">
                        <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-linear-to-b from-primary-gradient-from via-primary to-primary-gradient-to opacity-40 hidden sm:block" />
                        <div className="space-y-10">
                            {STEPS.map((step, index) => (
                                <Reveal key={step} delay={index * 80}>
                                    <div className="relative flex items-start gap-6">
                                        <div className="shrink-0 w-16 h-16 rounded-full bg-background-container-high border-2 border-primary flex items-center justify-center text-primary font-bold text-xl z-10">
                                            {String(index + 1).padStart(2, "0")}
                                        </div>
                                        <div className="pt-2">
                                            <h3 className="text-lg font-bold text-on-surface mb-1">
                                                {t(`steps.${step}Title`)}
                                            </h3>
                                            <p className="text-sm text-on-surface-variant leading-relaxed">
                                                {t(`steps.${step}Text`)}
                                            </p>
                                        </div>
                                    </div>
                                </Reveal>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-background-container-lowest border-t border-outline-variant/50">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-14">
                        <Reveal>
                            <SectionHeader
                                badge={t("hero.badge")}
                                title={t("connect.title")}
                                subtitle={t("connect.subtitle")}
                            />
                        </Reveal>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {CONNECT.map((item, index) => (
                            <Reveal key={item.title} delay={index * 100}>
                                <div className="glass-card p-6 rounded-xl border border-outline-variant h-full">
                                    <div className="w-12 h-12 rounded-lg bg-primary-soft border border-primary-border flex items-center justify-center text-primary mb-4">
                                        <Icon name={item.icon} className="text-2xl" />
                                    </div>
                                    <h3 className="text-lg font-bold text-on-surface mb-2">
                                        {t(`connect.${item.title}`)}
                                    </h3>
                                    <p className="text-sm text-on-surface-variant leading-relaxed">
                                        {t(`connect.${item.text}`)}
                                    </p>
                                </div>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-background">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-14">
                        <Reveal>
                            <SectionHeader
                                badge={t("hero.badge")}
                                title={t("account.title")}
                                subtitle={t("account.subtitle")}
                            />
                        </Reveal>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {ACCOUNT.map((item, index) => (
                            <Reveal key={item.title} delay={index * 80}>
                                <div className="glass-card p-5 rounded-xl border border-outline-variant h-full">
                                    <div className="w-10 h-10 rounded-lg bg-primary-soft border border-primary-border flex items-center justify-center text-primary mb-3">
                                        <Icon name={item.icon} className="text-xl" />
                                    </div>
                                    <h3 className="text-base font-bold text-on-surface mb-1">
                                        {t(`account.${item.title}`)}
                                    </h3>
                                    <p className="text-xs text-on-surface-variant leading-relaxed">
                                        {t(`account.${item.text}`)}
                                    </p>
                                </div>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden bg-background-container-lowest border-t border-outline-variant/50">
                <div className="max-w-3xl mx-auto relative text-center">
                    <Reveal>
                        <div className="glass-card p-10 sm:p-14 rounded-3xl border border-primary-border relative overflow-hidden shadow-glow-primary-soft">
                            <div className="absolute -top-24 -left-24 w-72 h-72 bg-primary-soft rounded-full blur-[100px] pointer-events-none" />
                            <div className="relative z-10">
                                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-on-surface mb-4">
                                    {t("cta.title")}
                                </h2>
                                <p className="text-base sm:text-lg text-on-surface-variant max-w-xl mx-auto mb-8 leading-relaxed">
                                    {t("cta.subtitle")}
                                </p>
                                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                                    <LocalizedLink
                                        to="/login?mode=register"
                                        className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 ${primaryGradientActionClasses} px-8 py-3.5 rounded-xl font-bold text-sm shadow-glow-primary-lg hover:-translate-y-0.5 transition`}
                                    >
                                        <span>{t("cta.start")}</span>
                                        <Icon name="arrow_forward" className="text-lg" />
                                    </LocalizedLink>
                                    <LocalizedLink
                                        to="/features"
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-outline-variant bg-background-container/60 hover:bg-background-container-high text-on-surface px-8 py-3.5 rounded-xl font-semibold text-sm transition"
                                    >
                                        <IconBadge name="bolt" />
                                        <span>{t("steps.badge")}</span>
                                    </LocalizedLink>
                                </div>
                            </div>
                        </div>
                    </Reveal>
                </div>
            </section>

            <SiteFooter variant="page" />
            <BackToTop visible={showBackToTop} />
        </div>
    );
}