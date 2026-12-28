import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import SEO from "../components/SEO";
import SiteNavbar from "../components/Marketing/SiteNavbar";
import SiteFooter from "../components/Marketing/SiteFooter";
import Icon from "../components/ui/Icon";
import Reveal from "../components/ui/Reveal";
import BackToTop from "../components/Home/BackToTop";
import LocalizedLink from "../components/ui/LocalizedLink";
import { primaryGradientActionClasses } from "../components/ui/buttonStyles";

const PILLARS = [
    { icon: "lock", title: "auth", text: "auth" },
    { icon: "shield", title: "cookies", text: "cookies" },
    { icon: "check_circle", title: "password", text: "password" },
    { icon: "admin_panel_settings", title: "api", text: "api" },
    { icon: "person_off", title: "privacy", text: "privacy" },
    { icon: "lock", title: "comms", text: "comms" },
] as const;

export default function SecurityPage() {
    const { t } = useTranslation("security");
    const [showBackToTop, setShowBackToTop] = useState(false);

    useEffect(() => {
        const update = () => setShowBackToTop(window.scrollY > 400);
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

    const structuredData = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: t("seo.title"),
        description: t("seo.description"),
        url: "https://convotalk.live/security",
        inLanguage: "en",
        isPartOf: { "@id": "https://convotalk.live/#website" },
    });

    return (
        <div className="min-h-dvh-fallback bg-background text-on-surface antialiased selection:bg-primary selection:text-on-primary">
            <SEO
                title={t("seo.title")}
                description={t("seo.description")}
                canonical="/security"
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
                <div className="max-w-6xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {PILLARS.map((pillar, index) => (
                            <Reveal key={pillar.title} delay={index * 60}>
                                <div className="glass-card p-6 rounded-xl border border-outline-variant h-full flex items-start gap-4">
                                    <div className="w-12 h-12 shrink-0 rounded-lg bg-primary-soft border border-primary-border flex items-center justify-center text-primary">
                                        <Icon name={pillar.icon} className="text-2xl" />
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-on-surface mb-1">
                                            {t(`${pillar.title}.title`)}
                                        </h3>
                                        <p className="text-sm text-on-surface-variant leading-relaxed">
                                            {t(`${pillar.text}.text`)}
                                        </p>
                                    </div>
                                </div>
                            </Reveal>
                        ))}
                    </div>

                    <Reveal delay={200}>
                        <div className="mt-8 p-6 rounded-xl bg-background-container-high/60 border border-outline-variant flex items-start gap-4">
                            <div className="w-12 h-12 shrink-0 rounded-lg bg-primary-soft border border-primary-border flex items-center justify-center text-primary">
                                <Icon name="info" className="text-2xl" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-on-surface mb-1">
                                    {t("transparency.title")}
                                </h3>
                                <p className="text-sm text-on-surface-variant leading-relaxed">
                                    {t("transparency.text")}
                                </p>
                            </div>
                        </div>
                    </Reveal>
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
                                        to="/privacy"
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-outline-variant bg-background-container/60 hover:bg-background-container-high text-on-surface px-8 py-3.5 rounded-xl font-semibold text-sm transition"
                                    >
                                        <Icon name="description" className="text-lg" />
                                        <span>{t("cta.privacy")}</span>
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