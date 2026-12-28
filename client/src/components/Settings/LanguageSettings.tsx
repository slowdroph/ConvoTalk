import { useTranslation } from "react-i18next";
import LanguageSelector from "../ui/LanguageSelector";

export default function LanguageSettings() {
    const { t } = useTranslation(["settings", "common"]);

    return (
        <div className="space-y-6">

            <div className="max-w-md space-y-2">
                <label
                    htmlFor="interface-language"
                    className="block text-xs font-semibold text-on-surface"
                >
                    {t("common:language.label")}
                </label>
                <LanguageSelector id="interface-language" />
                <p className="text-xs leading-relaxed text-on-surface-variant">
                    {t("common:language.deviceHint")}
                </p>
            </div>
        </div>
    );
}
