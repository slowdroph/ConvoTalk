import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import AppBottomNav from "../components/Navigation/AppBottomNav";
import AppRail from "../components/Navigation/AppRail";
import VerificationBanner from "../components/Auth/VerificationBanner";
import { RoomsProvider } from "../providers/RoomsProvider";
import { FriendsProvider } from "../providers/FriendsProvider";
import { ActivityProvider } from "../providers/ActivityProvider";
import { BottomNavProvider } from "../providers/BottomNavProvider";
import NotificationBridge from "../features/notifications/NotificationBridge";
import { useBottomNav } from "../hooks/useBottomNav";

const NAV_HEIGHT = "calc(4rem + env(safe-area-inset-bottom))";

function AppShell() {
    const { hidden } = useBottomNav();
    const { t } = useTranslation("common");

    return (
        <div
            className="flex h-dvh-fallback overflow-hidden bg-background pt-[env(safe-area-inset-top)]"
            style={
                {
                    "--app-bottom-nav-h": hidden ? "0px" : NAV_HEIGHT,
                } as CSSProperties
            }
        >
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-70 focus:inline-flex focus:items-center focus:rounded-lg focus:bg-surface-container-lowest focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
                {t("nav.skipToContent")}
            </a>
            <AppRail />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-(--app-bottom-nav-h) transition-[padding-bottom] duration-200 ease-out lg:pb-0">
                <VerificationBanner />
                <main
                    id="main-content"
                    tabIndex={-1}
                    className="flex min-h-0 flex-1 flex-col outline-none"
                >
                    <Outlet />
                </main>
            </div>
            <AppBottomNav />
        </div>
    );
}

export default function AppLayout() {
    return (
        <RoomsProvider>
            <NotificationBridge />
            <FriendsProvider>
                <ActivityProvider>
                    <BottomNavProvider>
                        <AppShell />
                    </BottomNavProvider>
                </ActivityProvider>
            </FriendsProvider>
        </RoomsProvider>
    );
}
