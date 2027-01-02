import { useState } from "react";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { FriendshipState, Post, PublicProfile } from "../../../types";
import Avatar from "../../../components/ui/Avatar";
import PresenceDot from "../../../components/ui/PresenceDot";
import {
    cardSurfaceClasses,
} from "../../../components/ui/cardStyles";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import CountryFlag from "../../../components/ui/CountryFlag";
import DropdownMenu from "../../../components/ui/DropdownMenu";
import ImageLightbox from "../../../components/ui/ImageLightbox";
import FriendshipAction from "../../friends/components/FriendshipAction";
import { countryName } from "../../../i18n/catalogs";
import { formatMemberSince } from "../../../utils/format";
import { formatLastSeen } from "../../../utils/formatLastSeen";
import { shareLink } from "../../../utils/share";
import { useToast } from "../../../contexts/ToastContext";
import ProfileDetailsEditor from "./ProfileDetailsEditor";
import ProfileLanguagesCard from "./ProfileLanguagesCard";
import { useMediaQuery } from "../../../hooks/useMediaQuery";
import ActivityUtilityLink from "../../activity/components/ActivityUtilityLink";

interface ProfileSidebarProps {
    profile: PublicProfile;
    online: boolean;
    isSelf: boolean;
    showSettingsLink?: boolean;
    showEditProfile?: boolean;
    showStatusShortcut?: boolean;
    friendship: FriendshipState;
    onFriendshipChange: (next: FriendshipState) => void;
    starting: boolean;
    startError: string | null;
    photos: Post[];
    blocking: boolean;
    onStartConversation: () => void;
    onOpenGallery: () => void;
    onBlock: () => void;
    onUnblock: () => void;
}

const MAX_THUMBNAILS = 4;

const menuItemClass = `flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-on-surface transition-colors hover:bg-surface-container-high   ${focusRingClasses}`;

const menuDangerClass = `flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-danger-soft hover:text-danger ${focusRingClasses}`;

export default function ProfileSidebar({
    profile,
    online,
    isSelf,
    showSettingsLink = false,
    showEditProfile = false,
    showStatusShortcut = false,
    friendship,
    onFriendshipChange,
    starting,
    startError,
    photos,
    blocking,
    onStartConversation,
    onOpenGallery,
    onBlock,
    onUnblock,
}: ProfileSidebarProps) {
    const { t } = useTranslation("profile");
    const { t: tCommon } = useTranslation("common");
    const { showToast } = useToast();
    const isDesktop = useMediaQuery("(min-width: 1024px)");
    const [copiedId, setCopiedId] = useState(false);
    const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);

    const profilePhoto = profile.avatar || null;
    const thumbnails = photos.slice(0, MAX_THUMBNAILS);
    const remaining = Math.max(0, photos.length - MAX_THUMBNAILS);
    const blockedByMe = Boolean(profile.blockedByMe);
    const status = profile.status?.trim() ?? "";

    const profileUrl =
        typeof window !== "undefined"
            ? `${window.location.origin}/profile/${profile._id}`
            : "";

    const copyText = async (value: string, success: string) => {
        try {
            await navigator.clipboard.writeText(value);
            showToast({ type: "success", message: success });
            return true;
        } catch {
            showToast({
                type: "error",
                message: t("sidebar.copyError"),
            });
            return false;
        }
    };

    const handleCopyId = async () => {
        if (!profile.publicId) return;
        const ok = await copyText(`#${profile.publicId}`, t("sidebar.idCopied"));
        if (ok) {
            setCopiedId(true);
            window.setTimeout(() => setCopiedId(false), 2000);
        }
    };

    const handleCopyLink = () => {
        void copyText(profileUrl, t("sidebar.linkCopied"));
    };

    const handleShareProfile = async () => {
        const result = await shareLink({
            title: t("sidebar.shareTitle", { name: profile.name }),
            text: t("sidebar.shareText", { name: profile.name }),
            url: profileUrl,
        });

        if (result === "copied") {
            showToast({
                type: "success",
                message: t("sidebar.linkCopied"),
            });
        } else if (result === "failed") {
            showToast({
                type: "error",
                message: t("sidebar.shareFailed"),
            });
        }
    };

    return (
        <section
            aria-label={t("sidebar.aria", { name: profile.name })}
            className={`${cardSurfaceClasses} overflow-hidden`}
        >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-primary-gradient-from via-primary-gradient-to to-background lg:aspect-[4/3]">
                {profilePhoto ? (
                    <img
                        src={profilePhoto}
                        alt={t("sidebar.avatarAlt", { name: profile.name })}
                        className="h-full w-full object-cover"
                    />
                ) : (
                    <div className="flex h-full w-full items-center justify-center">
                        <Avatar
                            name={profile.name}
                            size="lg"
                            className="ring-4 ring-on-overlay/20"
                        />
                    </div>
                )}

                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-overlay/45 via-transparent to-transparent"
                />

                <span
                    className={`absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-overlay/50 px-2 py-1 text-xs font-medium text-on-overlay backdrop-blur-sm ${
                        online ? "" : "text-on-overlay/80"
                    }`}
                >
                    <PresenceDot
                        online={online}
                        size="xs"
                        className={online ? "animate-pulse" : ""}
                    />
                    {online ? t("sidebar.onlineNow") : t("sidebar.offline")}
                </span>

                {profilePhoto && (
                    <ImageLightbox
                        src={profilePhoto}
                        alt={t("sidebar.avatarAlt", { name: profile.name })}
                        triggerLabel={t("sidebar.expandPhoto")}
                        className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-overlay/50 text-on-overlay backdrop-blur-sm transition-colors hover:bg-overlay/70"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            aria-hidden="true"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.8}
                                d="M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4"
                            />
                        </svg>
                    </ImageLightbox>
                )}
            </div>

            {thumbnails.length > 0 && (
                <div className="grid grid-cols-5 gap-1.5 border-b border-outline-variant bg-surface-container-low p-2  ">
                    {thumbnails.map((post) => (
                        <ImageLightbox
                            key={post._id}
                            src={post.image?.url ?? ""}
                            alt={
                                post.content
                                    ? post.content.slice(0, 60)
                                    : t("sidebar.thumbnailAlt")
                            }
                            className="group relative block aspect-square overflow-hidden rounded-lg border border-outline-variant bg-surface-container-high  "
                            imageClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                    ))}

                    {remaining > 0 ? (
                        <button
                            type="button"
                            onClick={onOpenGallery}
                            aria-label={t("sidebar.viewAllPhotos", {
                                count: photos.length,
                            })}
                            className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-outline-variant bg-surface-container text-sm font-bold text-on-surface-variant transition-colors hover:border-primary-border hover:text-primary     "
                        >
                            +{remaining}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onOpenGallery}
                            aria-label={t("sidebar.openGallery")}
                            title={t("sidebar.openGallery")}
                            className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-outline-variant bg-surface-container text-on-surface-variant transition-colors hover:border-primary-border hover:text-primary     "
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                                />
                            </svg>
                        </button>
                    )}
                </div>
            )}

            <div className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="min-w-0 truncate text-2xl font-bold tracking-tight text-on-surface ">
                        {profile.name}
                    </h1>
                    {profile.age != null && (
                        <span
                            title={t("sidebar.age", { count: profile.age })}
                            className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary  "
                        >
                            {t("sidebar.age", { count: profile.age })}
                        </span>
                    )}
                    {profile.country && (
                        <CountryFlag
                            country={profile.country}
                            name={countryName(profile.country, profile.country)}
                            className="h-3.5 w-5"
                        />
                    )}
                </div>

                {profile.publicId && (
                    <button
                        type="button"
                        onClick={handleCopyId}
                        title={t("sidebar.copyIdTitle")}
                        aria-label={t("sidebar.copyId")}
                        className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-high px-2.5 font-mono text-xs text-on-surface-variant transition-colors hover:border-primary-border hover:text-primary    "
                    >
                        <span>#{profile.publicId}</span>
                        {copiedId ? (
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-3 w-3 text-primary"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M5 13l4 4L19 7"
                                />
                            </svg>
                        ) : (
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-3 w-3"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                                />
                            </svg>
                        )}
                    </button>
                )}

                <div className="mt-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-on-surface-variant ">
                        {(status || isSelf) && (
                            <span
                                className={`min-w-0 break-words ${
                                    status
                                        ? ""
                                        : "italic text-on-surface-variant "
                                }`}
                            >
                                {status || t("status.empty")}
                            </span>
                        )}
                        {showStatusShortcut && (
                            <Link
                                to="/profile/edit#status"
                                className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary transition-colors hover:underline ${focusRingClasses}`}
                            >
                                {status
                                    ? t("status.editLabel")
                                    : t("status.addLabel")}
                            </Link>
                        )}
                    </div>

                    <ProfileDetailsEditor profile={profile} />
                </div>

                {blockedByMe && !isSelf && (
                    <p className="mt-3 rounded-lg border border-warning-border bg-warning-surface px-3 py-2 text-xs text-warning ">
                        {t("sidebar.blockedNotice")}
                    </p>
                )}

                {startError && (
                    <p className="mt-3 text-xs text-error ">
                        {startError}
                    </p>
                )}

                <div className="mt-3 space-y-2">
                    {showEditProfile && (
                        <Link
                            to="/profile/edit"
                            className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${primaryActionClasses}`}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                />
                            </svg>
                            {t("edit.title")}
                        </Link>
                    )}

                    <div className="flex items-center gap-2">
                        {isSelf && (
                            <button
                                type="button"
                                onClick={() => void handleShareProfile()}
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high    "
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="h-4 w-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    aria-hidden="true"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6.632l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z"
                                    />
                                </svg>
                                {t("sidebar.shareProfile")}
                            </button>
                        )}

                        {!isSelf &&
                            (blockedByMe ? (
                            <button
                                type="button"
                                onClick={onUnblock}
                                disabled={blocking}
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-danger hover:text-on-danger disabled:cursor-not-allowed disabled:opacity-50    "
                            >
                                {blocking ? (
                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-error-border border-t-transparent " />
                                ) : (
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.8}
                                            d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"
                                        />
                                    </svg>
                                )}
                                {t("sidebar.unblock")}
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={onStartConversation}
                                disabled={starting}
                                className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                            >
                                {starting ? (
                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                ) : (
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.8}
                                            d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                                        />
                                    </svg>
                                )}
                                {t("sidebar.chat")}
                            </button>
                        ))}

                        {!isSelf && !blockedByMe && (
                            <div className="flex w-full">
                                <FriendshipAction
                                    state={friendship}
                                    userId={profile._id}
                                    onChange={onFriendshipChange}
                                />
                            </div>
                        )}

                        <DropdownMenu
                            align="right"
                            trigger={(props) => (
                                <button
                                    {...props}
                                    type="button"
                                    aria-label={t("sidebar.moreActionsAria")}
                                    title={t("sidebar.moreActions")}
                                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low text-on-surface-variant transition-colors hover:border-primary-border hover:text-primary     ${focusRingClasses}`}
                                >
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="h-5 w-5"
                                        fill="currentColor"
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <circle cx="5" cy="12" r="1.6" />
                                        <circle cx="12" cy="12" r="1.6" />
                                        <circle cx="19" cy="12" r="1.6" />
                                    </svg>
                                </button>
                            )}
                        >
                            <button
                                type="button"
                                role="menuitem"
                                onClick={handleCopyLink}
                                className={menuItemClass}
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="h-4 w-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    aria-hidden="true"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={1.8}
                                        d="M13.828 10.172a4 4 0 010 5.656l-3 3a4 4 0 01-5.656-5.656l1.5-1.5M10.172 13.828a4 4 0 010-5.656l3-3a4 4 0 015.656 5.656l-1.5 1.5"
                                    />
                                </svg>
                                {t("sidebar.copyLink")}
                            </button>
                            {!isSelf && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                        if (blockedByMe) {
                                            onUnblock();
                                        } else {
                                            setBlockConfirmOpen(true);
                                        }
                                    }}
                                    disabled={blocking}
                                    className={menuDangerClass}
                                >
                                    {blockedByMe ? (
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className="h-4 w-4"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={1.8}
                                                d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"
                                            />
                                        </svg>
                                    ) : (
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            className="h-4 w-4"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={1.8}
                                                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                            />
                                        </svg>
                                    )}
                                    {blockedByMe
                                        ? t("sidebar.unblock")
                                        : t("sidebar.block")}
                                </button>
                            )}
                        </DropdownMenu>
                    </div>
                </div>

                {showSettingsLink && !isDesktop && (
                    <div className="mt-2 grid grid-cols-2 gap-2 lg:hidden">
                        <Link
                            to="/settings"
                            className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high ${focusRingClasses}`}
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                />
                            </svg>
                            {tCommon("nav.settings")}
                        </Link>
                        <ActivityUtilityLink variant="row" />
                    </div>
                )}
            </div>

            <div className="border-t border-outline-variant ">
                <ProfileLanguagesCard
                    languages={profile.languages}
                    languageLevels={profile.languageLevels}
                    isSelf={isSelf}
                />
            </div>

            <dl className="grid grid-cols-2 gap-2 border-t border-outline-variant px-5 py-4 ">
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-2.5 text-center  ">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant ">
                        {t("sidebar.memberSince")}
                    </dt>
                    <dd className="mt-1 text-xs font-semibold text-on-surface ">
                        {profile.createdAt
                            ? formatMemberSince(profile.createdAt)
                            : "—"}
                    </dd>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-2.5 text-center  ">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant ">
                        {t("sidebar.lastSeenLabel")}
                    </dt>
                    <dd className="mt-1 text-xs font-semibold text-on-surface ">
                        {online
                            ? t("sidebar.now")
                            : profile.lastSeen
                              ? formatLastSeen(profile.lastSeen, {
                                    short: true,
                                })
                              : "—"}
                    </dd>
                </div>
            </dl>

            <ConfirmDialog
                isOpen={blockConfirmOpen}
                title={t("sidebar.blockTitle")}
                message={t("sidebar.blockMessage", { name: profile.name })}
                confirmLabel={t("sidebar.block")}
                danger
                onConfirm={() => {
                    setBlockConfirmOpen(false);
                    onBlock();
                }}
                onCancel={() => setBlockConfirmOpen(false)}
            />
        </section>
    );
}
