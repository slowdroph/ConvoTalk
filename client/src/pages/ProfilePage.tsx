import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";
import { useSocket } from "../hooks/useSocket";
import { useToast } from "../contexts/ToastContext";
import { getErrorMessage } from "../utils/errors";
import { createDirectRoom } from "../services/rooms";
import AppFooter from "../components/Navigation/AppFooter";
import ProfileAboutTab from "../features/profile/components/ProfileAboutTab";
import ProfileGallery from "../features/profile/components/ProfileGallery";
import ProfilePublicationsTab from "../features/profile/components/ProfilePublicationsTab";
import ProfileSidebar from "../features/profile/components/ProfileSidebar";
import ProfileTabs, {
    type ProfileTab,
} from "../features/profile/components/ProfileTabs";
import { useProfile, useProfileGallery } from "../features/profile/hooks/useProfile";
import type { FriendshipState } from "../types";
import { useProfileSectionEditor } from "../features/profile/hooks/useProfileSectionEditor";
import {
    blockUser as blockUserRequest,
    removeAvatar as removeAvatarRequest,
    unblockUser as unblockUserRequest,
    updateAvatar as updateAvatarRequest,
} from "../features/profile/services/profileApi";

export default function ProfilePage() {
    const { t } = useTranslation("profile");
    const { t: tCommon } = useTranslation("common");
    const { userId } = useParams();
    const navigate = useNavigate();
    const { user, updateUser } = useAuth();
    const { onlineUsers } = useSocket();
    const { showToast } = useToast();

    const profileUserId = userId ?? user?._id ?? null;
    const isSelf = Boolean(
        user && profileUserId && user._id === profileUserId,
    );

    const {
        profile,
        stats,
        loading,
        statsLoading,
        error,
        notFound,
        refreshStats,
        reload,
    } = useProfile(profileUserId);

    usePageTitle(profile?.name ?? tCommon("nav.profile"));

    const contentHidden = Boolean(profile?.blockedByMe) && !isSelf;

    const {
        images,
        loading: galleryLoading,
        error: galleryError,
        retry: retryGallery,
    } = useProfileGallery(
        contentHidden ? null : profileUserId,
        stats?.photoCount ?? 0,
    );

    const [tab, setTab] = useState<ProfileTab>("about");
    const [starting, setStarting] = useState(false);
    const [startError, setStartError] = useState<string | null>(null);
    const [blocking, setBlocking] = useState(false);
    const [photoUploading, setPhotoUploading] = useState(false);
    const [friendshipOverrides, setFriendshipOverrides] = useState<
        Record<string, FriendshipState>
    >({});

    const editor = useProfileSectionEditor(profile, reload);

    const isOnline = Boolean(
        profileUserId &&
            onlineUsers.some((online) => online.userId === profileUserId),
    );

    const goToProfile = (authorId: string) => {
        navigate(authorId === user?._id ? "/profile" : `/profile/${authorId}`);
    };

    const handleStartConversation = async () => {
        if (!profileUserId || starting) return;
        setStarting(true);
        setStartError(null);
        try {
            const room = await createDirectRoom(profileUserId);
            navigate(`/chat/${room._id}`);
        } catch (err) {
            setStartError(getErrorMessage(err, t("page.startError")));
        } finally {
            setStarting(false);
        }
    };

    const handleBlock = async () => {
        if (!profileUserId || blocking) return;
        setBlocking(true);
        try {
            await blockUserRequest(profileUserId);
            showToast({
                type: "success",
                message: t("page.blocked"),
            });
            reload();
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("page.blockError")),
            });
        } finally {
            setBlocking(false);
        }
    };

    const handleUnblock = async () => {
        if (!profileUserId || blocking) return;
        setBlocking(true);
        try {
            await unblockUserRequest(profileUserId);
            showToast({
                type: "success",
                message: t("page.unblocked"),
            });
            reload();
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("page.unblockError")),
            });
        } finally {
            setBlocking(false);
        }
    };

    const handlePhotoSelected = async (file: File) => {
        if (photoUploading) return;
        if (!file.type.startsWith("image/")) {
            showToast({
                type: "error",
                message: t("page.imageTypeError"),
            });
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            showToast({
                type: "error",
                message: t("page.imageSizeError"),
            });
            return;
        }
        setPhotoUploading(true);
        try {
            const updated = await updateAvatarRequest(file);
            updateUser(updated);
            showToast({ type: "success", message: t("page.photoUpdated") });
            reload();
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("page.photoUpdateError")),
            });
        } finally {
            setPhotoUploading(false);
        }
    };

    const handleRemovePhoto = async () => {
        if (photoUploading) return;
        setPhotoUploading(true);
        try {
            const updated = await removeAvatarRequest();
            updateUser(updated);
            showToast({ type: "success", message: t("page.photoRemoved") });
            reload();
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("page.photoRemoveError")),
            });
        } finally {
            setPhotoUploading(false);
        }
    };

    if (!profileUserId) {
        return (
            <div className="flex h-full min-h-0 flex-col bg-noir-base">
                <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-500 dark:text-noir-text-muted">
                    {t("page.loading")}
                </div>
            </div>
        );
    }

    if (loading && !profile) {
        return (
            <div className="flex h-full min-h-0 flex-col bg-noir-base">
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                    <div className="mx-auto grid w-full max-w-6xl grid-cols-12 items-start gap-6 px-4 py-6 pb-8 sm:px-6">
                        <aside className="col-span-12 lg:col-span-4">
                            <div className="h-80 animate-pulse rounded-2xl bg-slate-200 dark:bg-noir-surface" />
                        </aside>
                        <section className="col-span-12 space-y-4 lg:col-span-8">
                            <div className="h-40 animate-pulse rounded-2xl bg-slate-200 dark:bg-noir-surface" />
                            <div className="h-48 animate-pulse rounded-2xl bg-slate-200 dark:bg-noir-surface" />
                        </section>
                    </div>
                </div>
            </div>
        );
    }

    if (notFound || error || !profile) {
        return (
            <div className="flex h-full min-h-0 flex-col bg-noir-base">
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-noir-text-bright">
                        {notFound
                            ? t("page.notFound")
                            : (error ?? t("page.loadError"))}
                    </p>
                    <div className="flex items-center gap-2">
                        {error && (
                            <button
                                type="button"
                                onClick={reload}
                                className="rounded-lg border border-slate-300 bg-slate-100 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-noir-border dark:bg-noir-surface-alt dark:text-noir-text-bright dark:hover:bg-noir-border"
                            >
                                {t("page.retry")}
                            </button>
                        )}
                        <Link
                            to="/feed"
                            className="rounded-lg border border-emerald-700/30 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-900/40"
                        >
                            {t("page.backToFeed")}
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col bg-noir-base">
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className="mx-auto grid w-full max-w-6xl grid-cols-12 items-start gap-6 px-4 py-6 pb-20 sm:px-6">
                    <aside className="col-span-12 self-start lg:sticky lg:top-6 lg:col-span-4">
                        <ProfileSidebar
                            profile={profile}
                            online={isOnline}
                            isSelf={isSelf}
                            friendship={
                                (profileUserId &&
                                    friendshipOverrides[profileUserId]) ||
                                profile.friendship || { status: "none" }
                            }
                            onFriendshipChange={(next) =>
                                profileUserId &&
                                setFriendshipOverrides((prev) => ({
                                    ...prev,
                                    [profileUserId]: next,
                                }))
                            }
                            starting={starting}
                            startError={startError}
                            photos={images}
                            blocking={blocking}
                            photoUploading={photoUploading}
                            editor={editor}
                            onStartConversation={() =>
                                void handleStartConversation()
                            }
                            onOpenGallery={() => setTab("gallery")}
                            onBlock={() => void handleBlock()}
                            onUnblock={() => void handleUnblock()}
                            onPhotoSelected={(file) =>
                                void handlePhotoSelected(file)
                            }
                            onRemovePhoto={() => void handleRemovePhoto()}
                        />
                    </aside>

                    <section
                        aria-label={t("page.profileAria", {
                            name: profile.name,
                        })}
                        className="col-span-12 flex flex-col gap-4 lg:col-span-8"
                    >
                        {contentHidden ? (
                            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 px-6 py-10 text-center">
                                <p className="text-sm font-semibold text-slate-800 dark:text-noir-text-bright">
                                    {t("page.hiddenTitle")}
                                </p>
                                <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-noir-text-muted">
                                    {t("page.hiddenMessage", {
                                        name: profile.name,
                                    })}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => void handleUnblock()}
                                    disabled={blocking}
                                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl border border-red-600/30 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800/40 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-900/40"
                                >
                                    {blocking ? (
                                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-red-600 border-t-transparent dark:border-red-400" />
                                    ) : null}
                                    {t("sidebar.unblock")}
                                </button>
                            </div>
                        ) : (
                            <>
                                <ProfileTabs
                                    active={tab}
                                    onChange={setTab}
                                    postCount={stats?.postCount ?? 0}
                                    authoredCount={stats?.authoredCount ?? 0}
                                    photoCount={stats?.photoCount ?? 0}
                                    loading={statsLoading}
                                />

                                <div
                                    role="tabpanel"
                                    id="profile-tabpanel"
                                    aria-labelledby={`profile-tab-${tab}`}
                                    className="flex flex-col gap-4"
                                >
                                    {tab === "about" && (
                                        <ProfileAboutTab
                                            profile={profile}
                                            profileUserId={profileUserId}
                                            isSelf={isSelf}
                                            currentUserId={user?._id}
                                            editor={editor}
                                            onOpenAuthor={goToProfile}
                                            onStatsChanged={() =>
                                                void refreshStats()
                                            }
                                        />
                                    )}

                                    {tab === "publications" && (
                                        <ProfilePublicationsTab
                                            profileUserId={profileUserId}
                                            profileName={profile.name}
                                            isSelf={isSelf}
                                            currentUserId={user?._id}
                                            onOpenAuthor={goToProfile}
                                            onStatsChanged={() =>
                                                void refreshStats()
                                            }
                                        />
                                    )}

                                    {tab === "gallery" && (
                                        <ProfileGallery
                                            images={images}
                                            loading={galleryLoading}
                                            error={galleryError}
                                            onRetry={retryGallery}
                                        />
                                    )}
                                </div>
                            </>
                        )}

                        <AppFooter className="pt-2" />
                    </section>
                </div>
            </div>
        </div>
    );
}
