import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { primaryGradientActionClasses } from "../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { DEFAULT_LANGUAGE } from "@shared/i18n";
import SEO from "../components/SEO";
import SiteNavbar from "../components/Marketing/SiteNavbar";
import SiteFooter from "../components/Marketing/SiteFooter";
import SectionHeader from "../components/Home/SectionHeader";
import FeatureCard from "../components/Home/FeatureCard";
import IconBadge from "../components/Home/IconBadge";
import Icon from "../components/ui/Icon";
import Reveal from "../components/ui/Reveal";
import BackToTop from "../components/Home/BackToTop";
import LocalizedLink from "../components/ui/LocalizedLink";
import { languageFromPath, localizePath, localeSegment } from "../i18n/routing";

const GRID_ITEMS = [
    { key: "realtime", icon: "bolt" },
    { key: "groups", icon: "groups" },
    { key: "calls", icon: "videocam" },
    { key: "files", icon: "cloud_upload" },
    { key: "organize", icon: "push_pin" },
    { key: "search", icon: "search" },
    { key: "friends", icon: "person_add" },
    { key: "notifications", icon: "notifications" },
    { key: "pwa", icon: "install_desktop" },
    { key: "ai", icon: "target" },
] as const;

const MESSAGING_LIST = [
    "messagingList1",
    "messagingList2",
    "messagingList3",
    "messagingList4",
    "messagingList5",
] as const;

const FILE_TYPES = [
    "filesType1",
    "filesType2",
    "filesType3",
    "filesType4",
] as const;

const GROUP_CARDS = [
    { icon: "admin_panel_settings", title: "rolesTitle", text: "rolesText" },
    { icon: "push_pin", title: "pinnedTitle", text: "pinnedText" },
    { icon: "notifications", title: "notifTitle", text: "notifText" },
] as const;

export default function FeaturesPage() {
    const { t } = useTranslation("features");
    const { pathname } = useLocation();
    const language = languageFromPath(pathname) ?? DEFAULT_LANGUAGE;
    const [showBackToTop, setShowBackToTop] = useState(false);

    useEffect(() => {
        const update = () => setShowBackToTop(window.scrollY > 400);
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

    const structuredData = useMemo(() => {
        const origin = "https://convotalk.live";
        return JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "ConvoTalk",
            url: `${origin}${localizePath(language, "/features")}`,
            description: t("seo.description"),
            applicationCategory: "CommunicationApplication",
            operatingSystem: "Web",
            browserRequirements: "Requires JavaScript",
            inLanguage: language,
            isAccessibleForFree: true,
            featureList: GRID_ITEMS.map((item) => t(`grid.${item.key}Title`)),
            screenshot: `${origin}/og/${
                localeSegment(language) || "en"
            }.png`,
            publisher: { "@id": `${origin}/#organization` },
        });
    }, [t, language]);

    return (
        <div className="min-h-dvh-fallback bg-background text-on-surface font-sans antialiased selection:bg-primary selection:text-on-primary">
            <SEO
                title={t("seo.title")}
                description={t("seo.description")}
                canonical="/features"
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
                    <Reveal delay={300}>
                        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                            <LocalizedLink
                                to="/login?mode=register"
                                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 ${primaryGradientActionClasses} px-7 py-3.5 rounded-lg font-semibold text-sm shadow-[0_0_25px_rgba(0,168,75,0.4)] hover:shadow-[0_0_35px_rgba(89,224,123,0.6)] hover:-translate-y-0.5 transition`}
                            >
                                <span>{t("cta.start")}</span>
                                <Icon name="arrow_forward" className="text-lg" />
                            </LocalizedLink>
                            <LocalizedLink
                                to="/how-it-works"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-outline-variant bg-surface-container/60 hover:bg-surface-container-high text-on-surface px-7 py-3.5 rounded-lg font-semibold text-sm transition"
                            >
                                <span>{t("home:nav.howItWorks")}</span>
                            </LocalizedLink>
                        </div>
                    </Reveal>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center max-w-3xl mx-auto mb-16">
                        <Reveal>
                            <SectionHeader
                                badge={t("grid.badge")}
                                title={t("grid.title")}
                                subtitle={t("grid.subtitle")}
                            />
                        </Reveal>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {GRID_ITEMS.map((item, idx) => (
                            <Reveal key={item.key} delay={idx * 60}>
                                <FeatureCard
                                    icon={item.icon}
                                    title={t(`grid.${item.key}Title`)}
                                    description={t(`grid.${item.key}Description`)}
                                />
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface-container-lowest/80 border-t border-outline-variant/50">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                    <div className="lg:col-span-5 order-2 lg:order-1 space-y-6">
                        <Reveal>
                            <SectionHeader
                                badge={t("showcase.messagingBadge")}
                                title={t("showcase.messagingTitle")}
                                subtitle={t("showcase.messagingSubtitle")}
                                align="left"
                            />
                        </Reveal>
                        <div className="space-y-3 pt-2">
                            {MESSAGING_LIST.map((key, idx) => (
                                <Reveal key={key} delay={idx * 60}>
                                    <div className="flex items-center gap-3 text-sm text-on-surface">
                                        <IconBadge
                                            name="check_circle"
                                            size="lg"
                                        />
                                        <span>{t(`showcase.${key}`)}</span>
                                    </div>
                                </Reveal>
                            ))}
                        </div>
                    </div>
                    <div className="lg:col-span-7 order-1 lg:order-2">
                        <Reveal>
                            <div className="glass-card rounded-2xl overflow-hidden shadow-2xl border border-outline-variant">
                                <div className="grid grid-cols-12 min-h-115">
                                    <div className="col-span-4 bg-surface-container-low border-r border-outline-variant/60 p-3 hidden sm:flex flex-col gap-2">
                                        <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-outline">
                                            ConvoTalk
                                        </div>
                                        {["A", "B", "C"].map((letter, i) => (
                                            <div
                                                key={letter}
                                                className={`flex items-center gap-2.5 p-2 rounded-lg ${
                                                    i === 1
                                                        ? "bg-primary/15 border border-primary/30"
                                                        : "hover:bg-surface-container-high"
                                                } transition-colors`}
                                            >
                                                <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold text-xs">
                                                    {letter}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-xs font-semibold text-on-surface truncate">
                                                        {letter === "A"
                                                            ? "Ana"
                                                            : letter === "B"
                                                              ? "Bruno"
                                                              : "Equipe"}
                                                    </p>
                                                    <p className="text-[10px] text-on-surface-variant truncate">
                                                        {t(
                                                            "showcase.messagingList1",
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="col-span-12 sm:col-span-8 flex flex-col justify-between bg-surface-container-lowest p-4 space-y-3 text-xs">
                                        <div className="flex flex-col items-start gap-1">
                                            <div className="bg-surface-container-high border border-outline-variant rounded-xl rounded-tl-sm p-3 max-w-[85%]">
                                                <p className="text-on-surface">
                                                    {t(
                                                        "showcase.messagingList2",
                                                    )}
                                                </p>
                                                <div className="flex items-center justify-end mt-1 text-[10px] text-primary">
                                                    {t(
                                                        "showcase.messagingList3",
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <div className="bg-primary-container/25 border border-primary/40 rounded-xl rounded-tr-sm p-3 max-w-[85%] text-on-surface">
                                                <p>
                                                    {t(
                                                        "showcase.messagingList4",
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 text-[11px] text-on-surface-variant italic">
                                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-surface-container-high border border-outline-variant">
                                                <span className="w-1.5 h-1.5 rounded-full bg-primary bounce-1" />
                                                <span className="w-1.5 h-1.5 rounded-full bg-primary bounce-2" />
                                                <span className="w-1.5 h-1.5 rounded-full bg-primary bounce-3" />
                                            </div>
                                            <span>
                                                {t("showcase.messagingList5")}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </Reveal>
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                    <div className="lg:col-span-5 space-y-6">
                        <Reveal>
                            <SectionHeader
                                badge={t("showcase.callsBadge")}
                                title={t("showcase.callsTitle")}
                                subtitle={t("showcase.callsSubtitle")}
                                align="left"
                            />
                        </Reveal>
                        <Reveal delay={100}>
                            <div className="p-4 rounded-xl bg-surface-container-high/60 border border-primary/30 flex items-start gap-3">
                                <IconBadge name="info" size="lg" />
                                <p className="text-sm text-on-surface-variant leading-relaxed">
                                    {t("showcase.callsNote")}
                                </p>
                            </div>
                        </Reveal>
                    </div>
                    <div className="lg:col-span-7">
                        <Reveal>
                            <div className="glass-card rounded-2xl overflow-hidden shadow-2xl border border-primary/30 relative">
                                <div className="relative bg-linear-to-b from-surface-container-low to-surface-container-lowest h-96 flex flex-col justify-between p-6">
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                        <div className="w-24 h-24 rounded-full bg-linear-to-tr from-primary to-primary-hover flex items-center justify-center text-3xl font-bold text-on-primary shadow-[0_0_40px_rgba(89,224,123,0.3)]">
                                            P
                                        </div>
                                        <div className="flex items-center gap-1.5 mt-4">
                                            <span className="w-1 h-5 bg-primary rounded-full animate-pulse" />
                                            <span
                                                className="w-1 h-8 bg-primary rounded-full animate-pulse"
                                                style={{ animationDelay: "0.15s" }}
                                            />
                                            <span
                                                className="w-1 h-3 bg-primary rounded-full animate-pulse"
                                                style={{ animationDelay: "0.3s" }}
                                            />
                                            <span
                                                className="w-1 h-7 bg-primary rounded-full animate-pulse"
                                                style={{ animationDelay: "0.45s" }}
                                            />
                                        </div>
                                    </div>
                                    <div className="relative z-10 flex items-center justify-between">
                                        <div className="flex items-center gap-2 bg-surface-container-lowest/80 backdrop-blur px-3 py-1.5 rounded-lg border border-outline-variant/60 text-xs">
                                            <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                                            <span className="font-bold text-on-surface">
                                                ConvoTalk
                                            </span>
                                            <span className="text-primary font-mono">
                                                1:1
                                            </span>
                                        </div>
                                    </div>
                                    <div className="relative z-20 self-center bg-surface-container/90 backdrop-blur-md px-5 py-2.5 rounded-full border border-outline-variant flex items-center gap-4 shadow-xl">
                                        <button
                                            type="button"
                                            aria-label={t("grid.callsTitle")}
                                            className="w-10 h-10 rounded-full bg-surface-container-high hover:bg-surface-bright flex items-center justify-center text-on-surface hover:text-primary transition-colors"
                                        >
                                            <Icon name="mic" className="text-[20px]" />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={t("grid.callsTitle")}
                                            className="w-10 h-10 rounded-full bg-surface-container-high hover:bg-surface-bright flex items-center justify-center text-on-surface hover:text-primary transition-colors"
                                        >
                                            <Icon name="videocam" className="text-[20px]" />
                                        </button>
                                        <div className="w-px h-6 bg-outline-variant" />
                                        <button
                                            type="button"
                                            aria-label={t("grid.callsTitle")}
                                            className="w-10 h-10 rounded-full bg-error-container hover:bg-red-700 flex items-center justify-center text-white transition-colors"
                                        >
                                            <Icon name="call_end" className="text-[20px]" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </Reveal>
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface-container-lowest border-t border-outline-variant/50">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                    <div className="lg:col-span-6 space-y-4">
                        <Reveal>
                            <div className="glass-card p-4 rounded-xl border border-outline-variant flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-lg bg-error-container/30 border border-error/40 flex items-center justify-center text-error">
                                        <Icon name="picture_as_pdf" className="text-xl" />
                                    </div>
                                    <div>
                                        <p className="text-xs sm:text-sm font-bold text-on-surface">
                                            relatorio.pdf
                                        </p>
                                        <p className="text-[11px] text-on-surface-variant">
                                            {t("showcase.filesType2")}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="p-2 rounded-lg bg-surface-container-high hover:bg-primary text-on-surface hover:text-on-primary transition-colors"
                                    title={t("showcase.filesType2")}
                                >
                                    <Icon name="download" className="text-[18px]" />
                                </button>
                            </div>
                        </Reveal>
                        <Reveal delay={100}>
                            <div className="glass-card p-4 rounded-xl border border-outline-variant space-y-2">
                                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                                    <span className="flex items-center gap-1 text-primary font-semibold">
                                        <Icon name="graphic_eq" className="text-[16px]" />
                                        {t("showcase.filesType3")}
                                    </span>
                                    <span className="font-mono">0:42</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                                        <Icon name="play_arrow" filled className="text-[20px]" />
                                    </div>
                                    <div className="flex-1 flex items-center gap-1 h-6">
                                        <div className="h-3 w-1 bg-primary rounded-full" />
                                        <div className="h-5 w-1 bg-primary rounded-full" />
                                        <div className="h-6 w-1 bg-primary rounded-full" />
                                        <div className="h-4 w-1 bg-primary rounded-full" />
                                        <div className="h-2 w-1 bg-outline rounded-full" />
                                    </div>
                                </div>
                            </div>
                        </Reveal>
                    </div>
                    <div className="lg:col-span-6 space-y-6">
                        <Reveal>
                            <SectionHeader
                                badge={t("showcase.filesBadge")}
                                title={t("showcase.filesTitle")}
                                subtitle={t("showcase.filesSubtitle")}
                                align="left"
                            />
                        </Reveal>
                        <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm text-on-surface">
                            {FILE_TYPES.map((key, idx) => (
                                <Reveal key={key} delay={100 + idx * 50}>
                                    <div className="flex items-center gap-2">
                                        <IconBadge
                                            name={
                                                ["description", "picture_as_pdf", "graphic_eq", "cloud_upload"][
                                                    idx
                                                ]
                                            }
                                        />
                                        <span>{t(`showcase.${key}`)}</span>
                                    </div>
                                </Reveal>
                            ))}
                        </div>
                        <Reveal delay={300}>
                            <div className="p-4 rounded-xl bg-surface-container-high/60 border border-primary/30 flex items-start gap-3">
                                <IconBadge name="description" size="xl" />
                                <div className="text-xs sm:text-sm">
                                    <span className="font-bold text-primary">
                                        {t("showcase.exportTitle")}
                                    </span>
                                    <p className="text-on-surface-variant mt-1 leading-relaxed">
                                        {t("showcase.exportText")}
                                    </p>
                                </div>
                            </div>
                        </Reveal>
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface">
                <div className="max-w-6xl mx-auto text-center">
                    <Reveal>
                        <SectionHeader
                            badge={t("groups.badge")}
                            title={t("groups.title")}
                            subtitle={t("groups.subtitle")}
                        />
                    </Reveal>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-14 text-left">
                        {GROUP_CARDS.map((card, idx) => (
                            <Reveal key={card.title} delay={idx * 100}>
                                <div className="glass-card p-5 rounded-xl h-full">
                                    <div className="w-8 h-8 rounded bg-primary/10 text-primary flex items-center justify-center font-bold mb-3">
                                        <Icon name={card.icon} className="text-lg" />
                                    </div>
                                    <h4 className="text-base font-bold text-on-surface mb-1">
                                        {t(`groups.${card.title}`)}
                                    </h4>
                                    <p className="text-xs text-on-surface-variant leading-relaxed">
                                        {t(`groups.${card.text}`)}
                                    </p>
                                </div>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 bg-surface-container-lowest border-t border-outline-variant/50">
                <div className="max-w-4xl mx-auto text-center">
                    <Reveal>
                        <SectionHeader
                            badge={t("notifications.badge")}
                            title={t("notifications.title")}
                            subtitle={t("notifications.subtitle")}
                        />
                    </Reveal>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-14 text-left">
                        <Reveal delay={100}>
                            <div className="glass-card p-6 rounded-xl border border-outline-variant h-full">
                                <div className="w-12 h-12 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center text-primary mb-4">
                                    <Icon name="notifications" className="text-2xl" />
                                </div>
                                <h3 className="text-lg font-bold text-on-surface mb-2">
                                    {t("notifications.inappTitle")}
                                </h3>
                                <p className="text-sm text-on-surface-variant leading-relaxed">
                                    {t("notifications.inappText")}
                                </p>
                            </div>
                        </Reveal>
                        <Reveal delay={200}>
                            <div className="glass-card p-6 rounded-xl border border-outline-variant h-full">
                                <div className="w-12 h-12 rounded-lg bg-primary-container/20 border border-primary/30 flex items-center justify-center text-primary mb-4">
                                    <Icon name="push_pin" className="text-2xl" />
                                </div>
                                <h3 className="text-lg font-bold text-on-surface mb-2">
                                    {t("notifications.pushTitle")}
                                </h3>
                                <p className="text-sm text-on-surface-variant leading-relaxed">
                                    {t("notifications.pushText")}
                                </p>
                            </div>
                        </Reveal>
                    </div>
                </div>
            </section>

            <section className="py-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden bg-surface">
                <div className="max-w-5xl mx-auto relative">
                    <Reveal>
                        <div className="glass-card p-10 sm:p-16 rounded-3xl border border-primary/40 relative overflow-hidden text-center shadow-[0_0_50px_rgba(0,168,75,0.15)]">
                            <div className="absolute -top-24 -left-24 w-72 h-72 bg-primary/20 rounded-full blur-[100px] pointer-events-none" />
                            <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-primary-container/20 rounded-full blur-[100px] pointer-events-none" />
                            <div className="relative z-10">
                                <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-on-surface mb-6">
                                    {t("cta.title")}
                                </h2>
                                <p className="text-base sm:text-xl text-on-surface-variant max-w-2xl mx-auto mb-10 leading-relaxed">
                                    {t("cta.subtitle")}
                                </p>
                                <LocalizedLink
                                    to="/login?mode=register"
                                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 ${primaryGradientActionClasses} px-8 py-4 rounded-xl font-bold text-sm shadow-[0_0_30px_rgba(0,168,75,0.5)] hover:shadow-[0_0_40px_rgba(89,224,123,0.7)] hover:-translate-y-0.5 transition`}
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