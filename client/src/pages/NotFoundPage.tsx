import { useTranslation } from "react-i18next";
import NotFoundContent from "../components/NotFoundContent";
import SEO from "../components/SEO";

export default function NotFoundPage() {
    const { t } = useTranslation("common");

    return (
        <main className="flex min-h-dvh-fallback flex-col items-center justify-center bg-background px-6 py-24 text-on-surface">
            <SEO
                title={t("notFound.title")}
                description={t("notFound.description")}
                noindex
            />
            <NotFoundContent />
        </main>
    );
}
