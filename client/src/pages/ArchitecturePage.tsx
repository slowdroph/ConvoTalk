import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import SEO from "../components/SEO";
import SiteNavbar from "../components/Marketing/SiteNavbar";
import SiteFooter from "../components/Marketing/SiteFooter";
import SectionHeader from "../components/Home/SectionHeader";
import Icon from "../components/ui/Icon";
import Reveal from "../components/ui/Reveal";
import BackToTop from "../components/Home/BackToTop";
import LocalizedLink from "../components/ui/LocalizedLink";
import { primaryGradientActionClasses } from "../components/ui/buttonStyles";

const DIAGRAM = [
    { icon: "devices", label: "client", text: "clientText" },
    { icon: "dns", label: "edge", text: "edgeText" },
    { icon: "bolt", label: "api", text: "apiText" },
    { icon: "database", label: "data", text: "dataText" },
] as const;

const SECTIONS = [
    { icon: "devices", title: "frontend", text: "frontend" },
    { icon: "dns", title: "backend", text: "backend" },
    { icon: "database", title: "data", text: "data" },
    { icon: "bolt", title: "realtime", text: "realtime" },
    { icon: "lock", title: "auth", text: "auth" },
    { icon: "videocam", title: "webrtc", text: "webrtc" },
    { icon: "cloud_upload", title: "deploy", text: "deploy" },
] as const;

const STACK = [
    "react",
    "typescript",
    "node",
    "express",
    "mongodb",
    "socketio",
    "webrtc",
    "tailwind",
] as const;

export default function ArchitecturePage() {
    const { t } = useTranslation("architecture");
    const [showBackToTop, setShowBackToTop] = useState(false);

    useEffect(() => {
        const update = () => setShowBackToTop(window.scrollY > 400);
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

    const structuredData = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "TechArticle",
        headline: t("seo.title"),
        description: t("seo.description"),
        inLanguage: "en",
        isPartOf: { "@id": "https://convotalk.live/#website" },
    });

    return (
        <div className="min-h-dvh-fallback bg-background text-on-surface font-sans antialiased selection:bg-primary selection:text-on-primary">
            <SEO
                title={t("seo.title")}
                description={t("seo.description")}
                canonical="/architecture"
            />
            <Helmet>
                <script type="application/ld+json">{structuredData}</script>
            </Helmet>

            <SiteNavbar />

            <section className="relative pt-32 pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden bg-grid-dots">
                <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-175 h-137.5 bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
                <div className="max-w-4xl mx-auto text-center relative z-10">
                    <Reveal>
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-primary/30 bg-surface-container-high/60 backdrop-blur text-xs font-medium text-on-surface mb-8 shadow-sm">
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

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface">
                <div className="max-w-6xl mx-auto">
                    <Reveal>
                        <div className="glass-card p-8 rounded-2xl border border-outline-variant">
                            <div className="flex flex-col lg:flex-row items-stretch justify-between gap-3">
                                {DIAGRAM.map((node, index) => (
                                    <div
                                        key={node.label}
                                        className="flex lg:flex-row flex-col items-center gap-3 flex-1"
                                    >
                                        <div className="flex-1 w-full p-5 rounded-xl bg-surface-container border border-outline-variant text-left hover:border-primary/40 transition-colors h-full">
                                            <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider mb-2">
                                                <Icon
                                                    name={node.icon}
                                                    className="text-[18px]"
                                                />
                                                <span>
                                                    {t(`diagram.${node.label}`)}
                                                </span>
                                            </div>
                                            <p className="text-xs text-on-surface-variant leading-relaxed">
                                                {t(`diagram.${node.text}`)}
                                            </p>
                                        </div>
                                        {index < DIAGRAM.length - 1 && (
                                            <div className="flex items-center justify-center text-primary font-mono text-[11px] py-1 lg:py-0 px-1">
                                                <span className="hidden lg:block">
                                                    â†’
                                                </span>
                                                <span className="lg:hidden">â†“</span>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-on-surface-variant">
                                <Icon name="videocam" className="text-primary text-[16px]" />
                                <span className="font-mono text-primary">
                                    {t("diagram.rtc")}
                                </span>
                            </div>
                        </div>
                    </Reveal>

                    <Reveal delay={100}>
                        <div className="mt-10 flex flex-wrap items-center justify-center gap-2.5">
                            {STACK.map((key) => (
                                <span
                                    key={key}
                                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-container-high border border-outline-variant text-on-surface"
                                >
                                    {t(`stack.${key}`)}
                                </span>
                            ))}
                        </div>
                    </Reveal>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface-container-lowest border-t border-outline-variant/50">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-14">
                        <Reveal>
                            <SectionHeader
                                badge={t("hero.badge")}
                                title={t("backend.title")}
                                subtitle={t("backend.text")}
                            />
                        </Reveal>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {SECTIONS.map((section, index) => (
                            <Reveal key={section.title} delay={index * 60}>
                                <div className="glass-card p-6 rounded-xl border border-outline-variant h-full flex items-start gap-4">
                                    <div className="w-12 h-12 shrink-0 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center text-primary">
                                        <Icon name={section.icon} className="text-2xl" />
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-on-surface mb-1">
                                            {t(`${section.title}.title`)}
                                        </h3>
                                        <p className="text-sm text-on-surface-variant leading-relaxed">
                                            {t(`${section.text}.text`)}
                                        </p>
                                    </div>
                                </div>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden bg-surface">
                <div className="max-w-3xl mx-auto relative text-center">
                    <Reveal>
                        <div className="glass-card p-10 sm:p-14 rounded-3xl border border-primary/40 relative overflow-hidden shadow-[0_0_50px_rgba(0,168,75,0.15)]">
                            <div className="absolute -top-24 -left-24 w-72 h-72 bg-primary/20 rounded-full blur-[100px] pointer-events-none" />
                            <div className="relative z-10">
                                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-on-surface mb-4">
                                    {t("cta.title")}
                                </h2>
                                <p className="text-base sm:text-lg text-on-surface-variant max-w-xl mx-auto mb-8 leading-relaxed">
                                    {t("cta.subtitle")}
                                </p>
                                <LocalizedLink
                                    to="/login?mode=register"
                                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 ${primaryGradientActionClasses} px-8 py-3.5 rounded-xl font-bold text-sm shadow-[0_0_30px_rgba(0,168,75,0.5)] hover:-translate-y-0.5 transition`}
                                >
                                    <span>{t("cta.start")}</span>
                                    <Icon name="arrow_forward" className="text-lg" />
                                </LocalizedLink>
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