import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../../hooks/useAuth";
import { useToast } from "../../../contexts/ToastContext";
import { getErrorMessage } from "../../../utils/errors";
import type { PublicProfile, User } from "../../../types";
import { updateAbout, type AboutInput } from "../services/profileApi";

export type ProfileSection =
    | "bio"
    | "interests"
    | "status"
    | "details"
    | "languages";

export interface ProfileSectionEditor {
    active: ProfileSection | null;
    saving: boolean;
    error: string | null;
    canEdit: boolean;
    start: (section: ProfileSection) => void;
    cancel: () => void;
    save: (patch: Partial<AboutInput>) => Promise<boolean>;
    isEditing: (section: ProfileSection) => boolean;
}

export function toAboutInput(
    profile: PublicProfile,
    patch: Partial<AboutInput> = {},
): AboutInput {
    const hasLanguages = Boolean(profile.languages?.length);

    return {
        bio: profile.bio ?? "",
        interests: profile.interests ?? [],
        gender: profile.gender || undefined,
        birthdate: profile.birthdate ? profile.birthdate.slice(0, 10) : null,
        country: profile.country || null,
        city: profile.city || null,
        languages: hasLanguages ? profile.languages : undefined,
        languageLevels: hasLanguages ? profile.languageLevels : undefined,
        status: profile.status ?? "",
        ...patch,
    };
}

export function profilePatchFromUser(user: User): Partial<PublicProfile> {
    const patch: Partial<PublicProfile> = {};
    if (user.name !== undefined) patch.name = user.name;
    if (user.avatar !== undefined) patch.avatar = user.avatar;
    if (user.status !== undefined) patch.status = user.status;
    if (user.country !== undefined) patch.country = user.country;
    if (user.city !== undefined) patch.city = user.city;
    if (user.bio !== undefined) patch.bio = user.bio;
    if (user.interests !== undefined) patch.interests = user.interests;
    if (user.gender !== undefined) patch.gender = user.gender;
    if (user.birthdate !== undefined) patch.birthdate = user.birthdate;
    if (user.languages !== undefined) patch.languages = user.languages;
    if (user.languageLevels !== undefined) {
        patch.languageLevels = user.languageLevels;
    }
    return patch;
}

export function mergeProfileWithUser(
    profile: PublicProfile,
    user: User,
): PublicProfile {
    return { ...profile, ...profilePatchFromUser(user) };
}

export function useProfileSectionEditor(
    profile: PublicProfile | null,
    onSaved?: (updated: User) => void | Promise<void>,
): ProfileSectionEditor {
    const { t } = useTranslation("profile");
    const { user, updateUser } = useAuth();
    const { showToast } = useToast();
    const [active, setActive] = useState<ProfileSection | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const profileRef = useRef<PublicProfile | null>(profile);

    useEffect(() => {
        profileRef.current = profile;
    }, [profile]);

    const canEdit = Boolean(user?.verified);

    const start = (section: ProfileSection) => {
        if (!canEdit || saving) return;
        if (active && active !== section) return;
        setError(null);
        setActive(section);
    };

    const cancel = () => {
        if (saving) return;
        setError(null);
        setActive(null);
    };

    const save = async (patch: Partial<AboutInput>) => {
        const current = profileRef.current;
        if (!current || saving) return false;

        setSaving(true);
        setError(null);
        try {
            const updated = await updateAbout(toAboutInput(current, patch));
            profileRef.current = mergeProfileWithUser(current, updated);
            updateUser(updated);
            showToast({ type: "success", message: t("editor.saved") });
            setActive(null);
            await onSaved?.(updated);
            return true;
        } catch (err) {
            const message = getErrorMessage(err, t("editor.error"));
            setError(message);
            showToast({ type: "error", message });
            return false;
        } finally {
            setSaving(false);
        }
    };

    return {
        active,
        saving,
        error,
        canEdit,
        start,
        cancel,
        save,
        isEditing: (section) => active === section,
    };
}
