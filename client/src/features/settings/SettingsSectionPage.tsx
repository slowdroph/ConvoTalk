import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import NotFoundContent from "../../components/NotFoundContent";
import { getSettingsSection } from "./config";

export default function SettingsSectionPage() {
    const { section: slug } = useParams<{ section: string }>();
    const { t } = useTranslation("settings");
    const section = getSettingsSection(slug);

    if (!section) {
        return <NotFoundContent />;
    }

    const SectionComponent = section.component;
    const isDanger = section.id === "danger";

    return (
        <div className="mx-auto w-full max-w-3xl min-w-0">
            <header className="border-b border-outline-variant pb-5">
                <h1 className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
                    {t(section.titleKey)}
                </h1>
                <p className="mt-1 text-xs text-on-surface-variant sm:text-sm">
                    {t(section.descriptionKey)}
                </p>
            </header>

            <div
                className={`mt-6 min-w-0 rounded-xl border p-4 space-y-4 sm:p-5 lg:p-6 ${
                    isDanger
                        ? "border-danger-border bg-danger-soft"
                        : "border-outline-variant bg-surface-container"
                }`}
            >
                <SectionComponent />
            </div>
        </div>
    );
}
