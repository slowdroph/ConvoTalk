import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
    getStoredDoNotSellOrShare,
    isGlobalPrivacyControlOn,
    setDoNotSellOrShare,
} from "../lib/privacyChoices";

export default function PrivacyOptOut() {
    const { t } = useTranslation("legal");
    const [storedOptOut, setStoredOptOut] = useState(getStoredDoNotSellOrShare);
    const [gpc] = useState(isGlobalPrivacyControlOn);
    const optedOut = gpc || storedOptOut;

    const handleToggle = () => {
        if (gpc) return;
        const next = !storedOptOut;
        setDoNotSellOrShare(next);
        setStoredOptOut(next);
    };

    return (
        <div className="bg-surface-container-low p-5 rounded border border-outline-variant">
            <h3 className="text-base font-semibold text-on-surface">
                {t("optOut.title")}
            </h3>
            <p className="mt-2 text-sm leading-5 text-on-surface-variant">
                {t("optOut.description")}
            </p>
            {gpc && (
                <p className="mt-2 text-sm leading-5 text-on-surface-variant">
                    {t("optOut.gpcNote")}
                </p>
            )}
            <div className="mt-4 flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-on-surface">
                    {optedOut ? t("optOut.on") : t("optOut.off")}
                </span>
                <button
                    type="button"
                    role="switch"
                    aria-checked={optedOut}
                    aria-label={t("optOut.toggle")}
                    disabled={gpc}
                    onClick={handleToggle}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40 ${
                        gpc
                            ? "cursor-not-allowed bg-primary opacity-60"
                            : optedOut
                              ? "cursor-pointer bg-primary"
                              : "cursor-pointer bg-outline-variant"
                    }`}
                >
                    <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            optedOut ? "translate-x-5" : "translate-x-0.5"
                        } mt-0.5`}
                    />
                </button>
            </div>
        </div>
    );
}
