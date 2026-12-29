import { useTranslation } from "react-i18next";
import LocalizedLink from "../ui/LocalizedLink";

interface AuthTabsProps {
    active: "login" | "register";
}

const tabLinkClasses =
    "relative z-10 flex w-1/2 min-h-11 items-center justify-center py-2 px-3 text-center text-xs sm:text-sm rounded-lg [-webkit-tap-highlight-color:transparent] select-none touch-manipulation transition-[color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

export default function AuthTabs({ active }: AuthTabsProps) {
    const { t } = useTranslation("auth");
    const isLogin = active === "login";

    return (
        <nav
            aria-label={t("tabs.switchLabel")}
            className="relative mb-7 flex items-center rounded-xl border border-outline-variant bg-surface-container p-1"
        >
            <span
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg border border-outline-variant bg-surface-container-highest shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${isLogin ? "translate-x-0" : "translate-x-full"}`}
            />
            <LocalizedLink
                to="/login"
                replace
                aria-current={isLogin ? "page" : undefined}
                className={`${tabLinkClasses} ${isLogin ? "font-semibold text-on-surface" : "font-medium text-on-surface-variant hover:text-on-surface"}`}
            >
                {t("tabs.login")}
            </LocalizedLink>
            <LocalizedLink
                to="/register"
                replace
                aria-current={!isLogin ? "page" : undefined}
                className={`${tabLinkClasses} ${!isLogin ? "font-semibold text-on-surface" : "font-medium text-on-surface-variant hover:text-on-surface"}`}
            >
                {t("tabs.register")}
            </LocalizedLink>
        </nav>
    );
}
