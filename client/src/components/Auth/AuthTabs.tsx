import { useRef } from "react";
import { useTranslation } from "react-i18next";

interface AuthTabsProps {
    isLogin: boolean;
    onChange: (isLogin: boolean) => void;
}

const tabButtonClasses =
    "relative z-10 w-1/2 min-h-11 py-2 px-3 text-xs sm:text-sm rounded-lg [-webkit-tap-highlight-color:transparent] select-none touch-manipulation transition-[color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring cursor-pointer";

export default function AuthTabs({ isLogin, onChange }: AuthTabsProps) {
    const { t } = useTranslation("auth");
    const loginRef = useRef<HTMLButtonElement>(null);
    const registerRef = useRef<HTMLButtonElement>(null);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const nextIsLogin = e.key === "ArrowLeft";
        onChange(nextIsLogin);
        (nextIsLogin ? loginRef : registerRef).current?.focus();
    };

    return (
        <div
            role="tablist"
            aria-label={t("tabs.switchLabel")}
            onKeyDown={handleKeyDown}
            className="relative mb-7 flex items-center rounded-xl border border-outline-variant bg-surface-container p-1"
        >
            <span
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg border border-outline-variant bg-surface-container-highest shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${isLogin ? "translate-x-0" : "translate-x-full"}`}
            />
            <button
                ref={loginRef}
                role="tab"
                type="button"
                aria-selected={isLogin}
                tabIndex={isLogin ? 0 : -1}
                onClick={() => onChange(true)}
                className={`${tabButtonClasses} ${isLogin ? "font-semibold text-on-surface" : "font-medium text-on-surface-variant hover:text-on-surface"}`}
            >
                {t("tabs.login")}
            </button>
            <button
                ref={registerRef}
                role="tab"
                type="button"
                aria-selected={!isLogin}
                tabIndex={!isLogin ? 0 : -1}
                onClick={() => onChange(false)}
                className={`${tabButtonClasses} ${!isLogin ? "font-semibold text-on-surface" : "font-medium text-on-surface-variant hover:text-on-surface"}`}
            >
                {t("tabs.register")}
            </button>
        </div>
    );
}
