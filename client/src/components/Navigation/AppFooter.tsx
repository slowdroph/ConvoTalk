import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { focusRingClasses } from "../ui/buttonStyles";

interface AppFooterProps {
    className?: string;
}

export default function AppFooter({ className = "" }: AppFooterProps) {
    const { t } = useTranslation("common");

    return (
        <footer
            className={`space-y-1.5 px-2 text-xs text-on-surface-variant  ${className}`}
        >
            <div className="flex flex-wrap gap-x-2 gap-y-1">
                <Link
                    to="/privacy"
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded px-2 transition-colors hover:text-on-surface  ${focusRingClasses}`}
                >
                    {t("footer.privacy")}
                </Link>
                <Link
                    to="/terms"
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded px-2 transition-colors hover:text-on-surface  ${focusRingClasses}`}
                >
                    {t("footer.terms")}
                </Link>
            </div>
            <p className="font-geist text-xs text-on-surface-variant ">
                {t("footer.rights", { year: new Date().getFullYear() })}
            </p>
        </footer>
    );
}
