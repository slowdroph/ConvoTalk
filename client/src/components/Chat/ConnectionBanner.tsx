import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { useSocket } from "../../hooks/useSocket";
import { AuthContext } from "../../contexts/AuthContext";

const MAX_ATTEMPTS = 20;

export default function ConnectionBanner() {
    const { t } = useTranslation("chat");
    const { connected, reconnecting, reconnectAttempt, hasConnectedOnce } =
        useSocket();
    const auth = useContext(AuthContext);
    if (auth && !auth.user) return null;

    if (connected) return null;
    if (!hasConnectedOnce && !reconnecting) return null;

    return (
        <div className="bg-warning-surface border-b border-warning-border px-4 py-2 flex items-center justify-center gap-2  ">
            {reconnecting ? (
                <>
                    <div className="w-4 h-4 border-2 border-warning-border border-t-transparent rounded-full animate-spin" />
                    <p className="text-warning text-sm ">
                        {t("connection.reconnecting", {
                            attempt: reconnectAttempt,
                            max: MAX_ATTEMPTS,
                        })}
                    </p>
                </>
            ) : (
                <>
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4 text-error shrink-0 "
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M18.364 5.636a9 9 0 010 12.728m2.829-15.557a14.999 14.999 0 010 21.212m-5.658-5.657a4.5 4.5 0 010-6.364M6.343 17.657a9 9 0 010-12.728M3.514 21.899a15 15 0 010-21.212M8.464 14.536a4.5 4.5 0 000-6.364M12 12h.01"
                        />
                    </svg>
                    <p className="text-error text-sm ">
                        {t("connection.offline")}
                    </p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-3 py-1 bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-on-surface text-xs rounded-lg transition-colors    "
                    >
                        {t("connection.reconnect")}
                    </button>
                </>
            )}
        </div>
    );
}
