import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";
import { useToast } from "../contexts/ToastContext";
import { getErrorMessage } from "../utils/errors";
import Avatar from "../components/ui/Avatar";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import {
    cardPaddingClasses,
    cardSurfaceClasses,
} from "../components/ui/cardStyles";
import { focusRingClasses } from "../components/ui/buttonStyles";
import ProfileAboutCard from "../features/profile/components/ProfileAboutCard";
import ProfileDetailsEditor from "../features/profile/components/ProfileDetailsEditor";
import ProfileInterestsCard from "../features/profile/components/ProfileInterestsCard";
import ProfileLanguagesCard from "../features/profile/components/ProfileLanguagesCard";
import ProfileStatusEditor from "../features/profile/components/ProfileStatusEditor";
import { useProfile } from "../features/profile/hooks/useProfile";
import {
    profilePatchFromUser,
    useProfileSectionEditor,
    type ProfileSectionEditor,
} from "../features/profile/hooks/useProfileSectionEditor";
import {
    removeAvatar as removeAvatarRequest,
    updateAvatar as updateAvatarRequest,
} from "../features/profile/services/profileApi";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export default function ProfileEditPage() {
    const { t } = useTranslation("profile");
    const { user, updateUser } = useAuth();
    const { showToast } = useToast();
    const { hash } = useLocation();
    const userId = user?._id ?? null;

    const {
        profile,
        loading,
        error,
        notFound,
        applyProfilePatch,
        reload,
    } = useProfile(userId);

    usePageTitle(t("edit.title"));

    const editor = useProfileSectionEditor(profile, (updated) => {
        applyProfilePatch(profilePatchFromUser(updated));
    });

    const [photoUploading, setPhotoUploading] = useState(false);
    const [photoError, setPhotoError] = useState<string | null>(null);
    const [removePhotoConfirmOpen, setRemovePhotoConfirmOpen] =
        useState(false);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const statusInputRef = useRef<HTMLInputElement>(null);
    const statusSectionRef = useRef<HTMLElement>(null);
    const verificationNoticeRef = useRef<HTMLElement>(null);
    const hashHandledRef = useRef(false);
    const pendingStatusFocusRef = useRef(false);

    const verified = Boolean(user?.verified);
    const photoBusy =
        photoUploading || editor.saving || editor.active !== null;

    const effectiveEditor = useMemo<ProfileSectionEditor>(
        () => ({
            ...editor,
            saving: editor.saving || photoUploading,
        }),
        [editor, photoUploading],
    );

    useEffect(() => {
        if (hashHandledRef.current || hash !== "#status") return;
        if (!profile || !user) return;

        hashHandledRef.current = true;
        if (user.verified) {
            pendingStatusFocusRef.current = true;
            editor.start("status");
            return;
        }

        const target = verificationNoticeRef.current;
        if (!target) return;
        target.scrollIntoView?.({ block: "start" });
        target.focus({ preventScroll: true });
    }, [hash, profile, user, editor]);

    useEffect(() => {
        if (!pendingStatusFocusRef.current) return;
        if (!verified) {
            pendingStatusFocusRef.current = false;
            return;
        }
        if (editor.active !== "status" || !statusInputRef.current) return;

        pendingStatusFocusRef.current = false;
        statusSectionRef.current?.scrollIntoView?.({ block: "start" });
        statusInputRef.current.focus({ preventScroll: true });
    }, [editor.active, verified]);

    const handlePhotoSelected = async (file: File) => {
        if (photoBusy) return;
        if (!file.type.startsWith("image/")) {
            const message = t("page.imageTypeError");
            setPhotoError(message);
            showToast({ type: "error", message });
            return;
        }
        if (file.size > MAX_PHOTO_BYTES) {
            const message = t("page.imageSizeError");
            setPhotoError(message);
            showToast({ type: "error", message });
            return;
        }

        setPhotoUploading(true);
        setPhotoError(null);
        try {
            const updated = await updateAvatarRequest(file);
            updateUser(updated);
            applyProfilePatch(profilePatchFromUser(updated));
            showToast({ type: "success", message: t("page.photoUpdated") });
        } catch (err) {
            const message = getErrorMessage(err, t("page.photoUpdateError"));
            setPhotoError(message);
            showToast({ type: "error", message });
        } finally {
            setPhotoUploading(false);
        }
    };

    const handleRemovePhoto = async () => {
        if (photoBusy) return;
        setPhotoUploading(true);
        setPhotoError(null);
        try {
            const updated = await removeAvatarRequest();
            updateUser(updated);
            applyProfilePatch(profilePatchFromUser(updated));
            showToast({ type: "success", message: t("page.photoRemoved") });
        } catch (err) {
            const message = getErrorMessage(err, t("page.photoRemoveError"));
            setPhotoError(message);
            showToast({ type: "error", message });
        } finally {
            setPhotoUploading(false);
        }
    };

    if (!userId) {
        return (
            <div className="flex h-full min-h-0 flex-col bg-background">
                <div className="flex flex-1 items-center justify-center p-6 text-sm text-on-surface-variant">
                    {t("page.loading")}
                </div>
            </div>
        );
    }

    if (loading && !profile) {
        return (
            <div className="flex h-full min-h-0 flex-col bg-background">
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 pb-20 sm:px-6">
                        <div className="h-11 w-40 animate-pulse rounded-lg bg-surface-container-highest" />
                        <div className="h-24 animate-pulse rounded-xl bg-surface-container-highest" />
                        <div className="h-52 animate-pulse rounded-xl bg-surface-container-highest" />
                        <div className="h-40 animate-pulse rounded-xl bg-surface-container-highest" />
                    </div>
                </div>
            </div>
        );
    }

    if (notFound || error || !profile) {
        return (
            <div className="flex h-full min-h-0 flex-col bg-background">
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                    <p className="text-sm font-medium text-on-surface">
                        {notFound
                            ? t("page.notFound")
                            : (error ?? t("page.loadError"))}
                    </p>
                    <div className="flex items-center gap-2">
                        {error && (
                            <button
                                type="button"
                                onClick={reload}
                                className="min-h-11 rounded-lg border border-outline-variant bg-surface-container-high px-4 py-2 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-highest"
                            >
                                {t("page.retry")}
                            </button>
                        )}
                        <Link
                            to="/profile"
                            replace
                            className={`inline-flex min-h-11 items-center rounded-lg border border-primary-border bg-primary-soft px-4 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary-soft ${focusRingClasses}`}
                        >
                            {t("edit.backToProfile")}
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col bg-background">
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 sm:px-6">
                    <Link
                        to="/profile"
                        replace
                        className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-2 -ml-2 text-sm font-medium text-on-surface-variant transition-colors hover:text-primary ${focusRingClasses}`}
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
                                strokeWidth={2}
                                d="M15 19l-7-7 7-7"
                            />
                        </svg>
                        {t("edit.backToProfile")}
                    </Link>

                    <header className="mt-3">
                        <h1 className="text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
                            {t("edit.title")}
                        </h1>
                        <p className="mt-1.5 text-sm text-on-surface-variant">
                            {t("edit.description")}
                        </p>
                    </header>

                    {!verified && (
                        <section
                            ref={verificationNoticeRef}
                            tabIndex={-1}
                            aria-labelledby="profile-edit-verification-heading"
                            className="mt-5 rounded-xl border border-warning-border bg-warning-surface px-5 py-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                            <h2
                                id="profile-edit-verification-heading"
                                className="text-base font-bold text-on-surface"
                            >
                                {t("edit.verificationTitle")}
                            </h2>
                            <p className="mt-1 text-sm text-on-surface-variant">
                                {t("edit.verificationDescription")}
                            </p>
                        </section>
                    )}

                    <section
                        aria-labelledby="profile-edit-account-heading"
                        className={`mt-5 ${cardSurfaceClasses} ${cardPaddingClasses}`}
                    >
                        <h2
                            id="profile-edit-account-heading"
                            className="text-base font-bold text-on-surface"
                        >
                            {t("edit.accountTitle")}
                        </h2>
                        <p className="mt-1 text-sm text-on-surface-variant">
                            {t("edit.accountDescription")}
                        </p>
                        <Link
                            to="/settings/account"
                            className={`mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high ${focusRingClasses}`}
                        >
                            {t("edit.accountLink")}
                        </Link>
                    </section>

                    <div className="mt-5 space-y-4">
                        <section
                            aria-labelledby="profile-edit-photo-heading"
                            className={`${cardSurfaceClasses} ${cardPaddingClasses}`}
                        >
                            <h2
                                id="profile-edit-photo-heading"
                                className="text-base font-bold text-on-surface"
                            >
                                {t("edit.sections.photo")}
                            </h2>
                            <p className="mt-1 text-sm text-on-surface-variant">
                                {t("edit.sections.photoDescription")}
                            </p>
                            <div className="mt-4 flex flex-wrap items-center gap-4">
                                <Avatar
                                    src={profile.avatar || undefined}
                                    name={profile.name}
                                    size="lg"
                                />
                                {verified && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input
                                            ref={photoInputRef}
                                            id="profile-edit-photo-input"
                                            type="file"
                                            accept="image/*"
                                            aria-label={t("sidebar.changePhoto")}
                                            tabIndex={-1}
                                            disabled={photoBusy}
                                            className="sr-only"
                                            onChange={(event) => {
                                                const file =
                                                    event.target.files?.[0];
                                                event.target.value = "";
                                                if (file) {
                                                    void handlePhotoSelected(
                                                        file,
                                                    );
                                                }
                                            }}
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                photoInputRef.current?.click()
                                            }
                                            disabled={photoBusy}
                                            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClasses}`}
                                        >
                                            {photoUploading ? (
                                                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                            ) : null}
                                            {photoUploading
                                                ? t("edit.photoUploading")
                                                : t("sidebar.changePhoto")}
                                        </button>
                                        {profile.avatar && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setRemovePhotoConfirmOpen(
                                                        true,
                                                    )
                                                }
                                                disabled={photoBusy}
                                                className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-danger-border bg-danger-soft px-4 py-2 text-xs font-semibold text-danger transition-colors hover:bg-danger hover:text-on-danger disabled:cursor-not-allowed disabled:opacity-50 ${focusRingClasses}`}
                                            >
                                                {t("sidebar.removePhoto")}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                            <p className="mt-2 text-xs text-on-surface-variant">
                                {t("edit.sections.photoHint")}
                            </p>
                            {photoError && (
                                <p
                                    role="alert"
                                    className="mt-3 rounded-lg border border-error-border bg-error-surface px-3 py-2 text-xs text-error"
                                >
                                    {photoError}
                                </p>
                            )}
                        </section>

                        <section
                            id="profile-edit-status"
                            ref={statusSectionRef}
                            aria-labelledby="profile-edit-status-heading"
                            className={`${cardSurfaceClasses} ${cardPaddingClasses}`}
                        >
                            <h2
                                id="profile-edit-status-heading"
                                tabIndex={-1}
                                className="text-base font-bold text-on-surface outline-none"
                            >
                                {t("edit.sections.status")}
                            </h2>
                            <p className="mt-1 text-sm text-on-surface-variant">
                                {t("edit.sections.statusDescription")}
                            </p>
                            <div className="mt-3">
                                <ProfileStatusEditor
                                    status={profile.status}
                                    editor={effectiveEditor}
                                    inputRef={statusInputRef}
                                />
                            </div>
                        </section>

                        <ProfileAboutCard
                            bio={profile.bio}
                            isSelf
                            editor={effectiveEditor}
                        />

                        <ProfileInterestsCard
                            interests={profile.interests}
                            isSelf
                            editor={effectiveEditor}
                        />

                        <section
                            aria-labelledby="profile-edit-details-heading"
                            className={`${cardSurfaceClasses} ${cardPaddingClasses}`}
                        >
                            <h2
                                id="profile-edit-details-heading"
                                className="text-base font-bold text-on-surface"
                            >
                                {t("edit.sections.details")}
                            </h2>
                            <p className="mt-1 text-sm text-on-surface-variant">
                                {t("edit.sections.detailsDescription")}
                            </p>
                            <div className="mt-3">
                                <ProfileDetailsEditor
                                    profile={profile}
                                    editor={effectiveEditor}
                                />
                            </div>
                        </section>

                        <ProfileLanguagesCard
                            className={cardSurfaceClasses}
                            languages={profile.languages}
                            languageLevels={profile.languageLevels}
                            isSelf
                            editor={effectiveEditor}
                        />
                    </div>
                </div>
            </div>

            <ConfirmDialog
                isOpen={removePhotoConfirmOpen}
                title={t("sidebar.removePhotoTitle")}
                message={t("sidebar.removePhotoMessage")}
                confirmLabel={t("sidebar.remove")}
                danger
                onConfirm={() => {
                    setRemovePhotoConfirmOpen(false);
                    void handleRemovePhoto();
                }}
                onCancel={() => setRemovePhotoConfirmOpen(false)}
            />
        </div>
    );
}
