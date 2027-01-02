import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
    BrowserRouter,
    Navigate,
    Outlet,
    Route,
    Routes,
    useLocation,
} from "react-router-dom";
import { DEFAULT_LANGUAGE } from "@shared/i18n";
import {
    languageFromPath,
    localizePath,
    stripLocale,
} from "./i18n/routing";
import { useAuth } from "./hooks/useAuth";
import { useLanguage } from "./hooks/useLanguage";
import { LanguageProvider } from "./providers/LanguageProvider";
import { SocketProvider } from "./providers/SocketProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollToTop from "./components/ScrollToTop";
import ChatSkeleton from "./components/Skeletons/ChatSkeleton";
import SettingsSkeleton from "./components/Skeletons/SettingsSkeleton";
import AppLayout from "./layouts/AppLayout";
import NotFoundPage from "./pages/NotFoundPage";
import SettingsOverviewPage from "./features/settings/SettingsOverviewPage";
import SettingsSectionPage from "./features/settings/SettingsSectionPage";

const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const ConfirmEmailChangePage = lazy(
    () => import("./pages/ConfirmEmailChangePage"),
);
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const HomePage = lazy(() => import("./pages/HomePage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const FeedPage = lazy(() => import("./pages/FeedPage"));
const DiscoverPage = lazy(() => import("./pages/DiscoverPage"));
const DiscoverGroupsPage = lazy(() => import("./pages/DiscoverGroupsPage"));
const FriendsPage = lazy(() => import("./pages/FriendsPage"));
const ActivityPage = lazy(() => import("./pages/ActivityPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const ProfileEditPage = lazy(() => import("./pages/ProfileEditPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const FeaturesPage = lazy(() => import("./pages/FeaturesPage"));
const HowItWorksPage = lazy(() => import("./pages/HowItWorksPage"));
const ArchitecturePage = lazy(() => import("./pages/ArchitecturePage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));

function LoadingScreen() {
    const { t } = useTranslation("common");
    return (
        <div className="h-dvh-fallback bg-surface-container-high flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <p className="text-on-surface-variant text-sm">{t("actions.loading")}</p>
            </div>
        </div>
    );
}

function page(node: ReactNode) {
    return <Suspense fallback={<LoadingScreen />}>{node}</Suspense>;
}

function PrivateRoute({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth();
    const { language } = useLanguage();

    if (loading) return <LoadingScreen />;

    return user ? (
        <SocketProvider>{children}</SocketProvider>
    ) : (
        <Navigate to={localizePath(language, "/login")} replace />
    );
}

function PublicRoute({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth();

    if (loading) return <LoadingScreen />;

    return user ? <Navigate to="/chat" replace /> : <>{children}</>;
}

function DefaultLocaleLayout() {
    return <Outlet />;
}

function LocaleLayout() {
    const { pathname } = useLocation();
    const language = languageFromPath(pathname);

    if (!language) return <NotFoundPage />;
    if (language === DEFAULT_LANGUAGE) {
        return <Navigate to={stripLocale(pathname)} replace />;
    }
    return <Outlet />;
}

export default function App() {
    return (
        <BrowserRouter>
            <LanguageProvider>
                <ErrorBoundary>
                    <ScrollToTop />
                    <Routes>
                        {/* Public pages, default locale (unprefixed). */}
                        <Route element={<DefaultLocaleLayout />}>
                            <Route path="/" element={page(<HomePage />)} />
                            <Route
                                path="/login"
                                element={
                                    <PublicRoute>
                                        {page(<LoginPage />)}
                                    </PublicRoute>
                                }
                            />
                            <Route
                                path="/register"
                                element={
                                    <PublicRoute>
                                        {page(<RegisterPage />)}
                                    </PublicRoute>
                                }
                            />
                            <Route
                                path="/terms"
                                element={page(<TermsPage />)}
                            />
                            <Route
                                path="/privacy"
                                element={page(<PrivacyPage />)}
                            />
                            <Route
                                path="/features"
                                element={page(<FeaturesPage />)}
                            />
                            <Route
                                path="/how-it-works"
                                element={page(<HowItWorksPage />)}
                            />
                            <Route
                                path="/architecture"
                                element={page(<ArchitecturePage />)}
                            />
                            <Route
                                path="/security"
                                element={page(<SecurityPage />)}
                            />
                            <Route
                                path="/forgot-password"
                                element={page(<ForgotPasswordPage />)}
                            />
                        </Route>

                        {/* Account flows: never indexed, never locale-prefixed. */}
                        <Route
                            path="/verify-email"
                            element={page(<VerifyEmailPage />)}
                        />
                        <Route
                            path="/confirm-email-change"
                            element={page(<ConfirmEmailChangePage />)}
                        />
                        <Route
                            path="/reset-password"
                            element={page(<ResetPasswordPage />)}
                        />

                        {/* Authenticated app. */}
                        <Route
                            element={
                                <PrivateRoute>
                                    <AppLayout />
                                </PrivateRoute>
                            }
                        >
                            <Route
                                path="/chat/:roomId?"
                                element={
                                    <Suspense fallback={<ChatSkeleton />}>
                                        <ChatPage />
                                    </Suspense>
                                }
                            />
                            <Route
                                path="/activity"
                                element={page(<ActivityPage />)}
                            />
                            <Route path="/feed" element={page(<FeedPage />)} />
                            <Route
                                path="/discover"
                                element={page(<DiscoverPage />)}
                            />
                            <Route
                                path="/discover/groups"
                                element={page(<DiscoverGroupsPage />)}
                            />
                            <Route
                                path="/friends"
                                element={page(<FriendsPage />)}
                            />
                            <Route
                                path="/profile"
                                element={page(<ProfilePage />)}
                            />
                            <Route
                                path="/profile/edit"
                                element={page(<ProfileEditPage />)}
                            />
                            <Route
                                path="/profile/:userId"
                                element={page(<ProfilePage />)}
                            />
                            <Route
                                path="/settings"
                                element={
                                    <Suspense fallback={<SettingsSkeleton />}>
                                        <SettingsPage />
                                    </Suspense>
                                }
                            >
                                <Route index element={<SettingsOverviewPage />} />
                                <Route
                                    path=":section"
                                    element={<SettingsSectionPage />}
                                />
                            </Route>
                        </Route>

                        {/* Public pages, locale-prefixed (/es, /pt-br, /fr). */}
                        <Route path=":locale" element={<LocaleLayout />}>
                            <Route index element={page(<HomePage />)} />
                            <Route
                                path="login"
                                element={
                                    <PublicRoute>
                                        {page(<LoginPage />)}
                                    </PublicRoute>
                                }
                            />
                            <Route
                                path="register"
                                element={
                                    <PublicRoute>
                                        {page(<RegisterPage />)}
                                    </PublicRoute>
                                }
                            />
                            <Route
                                path="terms"
                                element={page(<TermsPage />)}
                            />
                            <Route
                                path="privacy"
                                element={page(<PrivacyPage />)}
                            />
                            <Route
                                path="features"
                                element={page(<FeaturesPage />)}
                            />
                            <Route
                                path="how-it-works"
                                element={page(<HowItWorksPage />)}
                            />
                            <Route
                                path="architecture"
                                element={page(<ArchitecturePage />)}
                            />
                            <Route
                                path="security"
                                element={page(<SecurityPage />)}
                            />
                            <Route
                                path="forgot-password"
                                element={page(<ForgotPasswordPage />)}
                            />
                        </Route>

                        <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                </ErrorBoundary>
            </LanguageProvider>
        </BrowserRouter>
    );
}
