import { useState, useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import { focusRingClasses } from "../ui/buttonStyles";
import {
    getSoundEnabled,
    setSoundEnabled,
    getBrowserNotificationsEnabled,
    setBrowserNotificationsEnabled,
    getTitleBadgeEnabled,
    setTitleBadgeEnabled,
} from "../../utils/notificationPrefs";
import {
    isPushSupported,
    getCurrentPushSubscription,
    subscribeToPush,
    unsubscribeFromPush,
} from "../../services/push";

function ToggleRow({
    title,
    description,
    checked,
    disabled = false,
    onChange,
}: {
    title: string;
    description: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (value: boolean) => void;
}) {
    const labelId = useId();
    const descriptionId = useId();

    return (
        <div className="flex items-center justify-between gap-4 py-3">
            <div className="pr-3">
                <h3
                    id={labelId}
                    className="text-xs font-semibold text-on-surface"
                >
                    {title}
                </h3>
                <p
                    id={descriptionId}
                    className="mt-0.5 text-[11px] leading-relaxed text-on-surface-variant"
                >
                    {description}
                </p>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-labelledby={labelId}
                aria-describedby={descriptionId}
                disabled={disabled}
                onClick={() => !disabled && onChange(!checked)}
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center ${focusRingClasses} ${
                    disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                }`}
            >
                <span
                    aria-hidden="true"
                    className={`relative inline-flex h-5 w-10 items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                        disabled
                            ? "bg-surface-container"
                            : checked
                              ? "bg-primary"
                              : "bg-outline-variant"
                    }`}
                >
                    <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                            checked ? "translate-x-5" : "translate-x-0"
                        }`}
                    />
                </span>
            </button>
        </div>
    );
}

export default function NotificationSettings() {
    const { t } = useTranslation("settings");
    const [sound, setSound] = useState(getSoundEnabled);
    const [browser, setBrowser] = useState(
        () =>
            isPushSupported() &&
            Notification.permission === "granted" &&
            getBrowserNotificationsEnabled(),
    );
    const [titleBadge, setTitleBadge] = useState(getTitleBadgeEnabled);
    const [pushLoading, setPushLoading] = useState(false);
    const [permissionStatus, setPermissionStatus] = useState<
        NotificationPermission | "unsupported"
    >(() => (isPushSupported() ? Notification.permission : "unsupported"));

    useEffect(() => {
        if (!isPushSupported()) {
            return;
        }

        let cancelled = false;

        // Verifica se já existe inscrição ativa no navegador
        getCurrentPushSubscription().then((sub) => {
            if (cancelled) return;
            if (sub && Notification.permission === "granted") {
                setBrowser(true);
                setBrowserNotificationsEnabled(true);
            } else {
                setBrowser(false);
            }
        });

        return () => {
            cancelled = true;
        };
    }, []);

    const handleSoundChange = (value: boolean) => {
        setSound(value);
        setSoundEnabled(value);
    };

    const handleBrowserChange = async (value: boolean) => {
        if (!isPushSupported()) {
            setBrowser(value);
            setBrowserNotificationsEnabled(value);
            return;
        }

        setPushLoading(true);
        try {
            if (value) {
                const permission = await Notification.requestPermission();
                setPermissionStatus(permission);

                if (permission === "granted") {
                    const success = await subscribeToPush();
                    if (success) {
                        setBrowser(true);
                        setBrowserNotificationsEnabled(true);
                    } else {
                        setBrowser(false);
                        setBrowserNotificationsEnabled(false);
                    }
                } else {
                    setBrowser(false);
                    setBrowserNotificationsEnabled(false);
                }
            } else {
                setBrowser(false);
                setBrowserNotificationsEnabled(false);
                await unsubscribeFromPush();
            }
        } catch (err) {
            console.error("Failed to toggle push notifications:", err);
        } finally {
            setPushLoading(false);
        }
    };

    const handleTitleBadgeChange = (value: boolean) => {
        setTitleBadge(value);
        setTitleBadgeEnabled(value);
    };

    return (
        <div className="space-y-5">
            <div className="border-b border-outline-variant pb-4">
                <h2 className="text-base font-semibold text-on-surface">
                    {t("notifications.title")}
                </h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                    {t("notifications.description")}
                </p>
            </div>

            {permissionStatus === "denied" && (
                <div className="p-3.5 bg-warning-surface border border-warning-border rounded-xl text-xs text-warning flex items-start gap-2.5">
                    <svg className="w-4 h-4 shrink-0 mt-0.5 text-warning" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span>
                        {t("notifications.permissionDenied")}
                    </span>
                </div>
            )}

            <div className="space-y-4 divide-y divide-noir-border/60">
                <ToggleRow
                    title={t("notifications.soundTitle")}
                    description={t("notifications.soundDescription")}
                    checked={sound}
                    onChange={handleSoundChange}
                />
                <div className="pt-3">
                    <ToggleRow
                        title={t("notifications.browserTitle")}
                        description={t("notifications.browserDescription")}
                        checked={browser}
                        disabled={pushLoading || permissionStatus === "denied"}
                        onChange={handleBrowserChange}
                    />
                </div>
                <div className="pt-3">
                    <ToggleRow
                        title={t("notifications.badgeTitle")}
                        description={t("notifications.badgeDescription")}
                        checked={titleBadge}
                        onChange={handleTitleBadgeChange}
                    />
                </div>
            </div>
        </div>
    );
}
