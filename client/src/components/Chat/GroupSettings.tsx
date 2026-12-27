import { useState, useEffect, useRef, useCallback } from "react";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../ui/buttonStyles";
import { useTranslation } from "react-i18next";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/errors";
import { useAuth } from "../../hooks/useAuth";
import Avatar from "../ui/Avatar";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import type { Room, PublicUser } from "../../types";

interface SearchResult {
    _id: string;
    name: string;
    publicId: string;
    avatar?: string;
    status?: string;
}

interface GroupSettingsProps {
    isOpen: boolean;
    room: Room;
    onClose: () => void;
    onRoomUpdated: (room: Room) => void;
    onRoomDeleted: (roomId: string) => void;
}

export default function GroupSettings({
    isOpen,
    room,
    onClose,
    onRoomUpdated,
    onRoomDeleted,
}: GroupSettingsProps) {
    const { t } = useTranslation("chat");
    const { user } = useAuth();
    const [name, setName] = useState(room.name);
    const [description, setDescription] = useState(room.description);
    const [visibility, setVisibility] = useState<"private" | "public">(
        room.visibility ?? "private",
    );
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<SearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [avatarLoading, setAvatarLoading] = useState(false);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const isCreator = room.createdBy === user?._id;
    const isAdmin = (room.admins ?? []).some((a) => a._id === user?._id);
    const canEdit = isCreator || isAdmin;

    const search = useCallback(
        async (term: string) => {
            if (term.trim().length < 3) {
                setResults([]);
                return;
            }
            if (term.includes("@")) {
                setResults([]);
                setError(t("group.searchEmailDisabled"));
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const { data } = await api.get(
                    `/users/search?q=${encodeURIComponent(term)}`,
                );
                const list = Array.isArray(data) ? data : (data?.data ?? []);
                setResults(list);
            } catch {
                setResults([]);
            } finally {
                setLoading(false);
            }
        },
        [t],
    );

    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
    const [prevRoomId, setPrevRoomId] = useState<string | null>(
        room?._id ?? null,
    );
    if (prevIsOpen !== isOpen || prevRoomId !== (room?._id ?? null)) {
        setPrevIsOpen(isOpen);
        setPrevRoomId(room?._id ?? null);
        if (isOpen) {
            setName(room.name);
            setDescription(room.description);
            setVisibility(room.visibility ?? "private");
            setQuery("");
            setResults([]);
            setError("");
            setAvatarPreview(null);
        }
    }

    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => search(query), 300);
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [query, search]);

    if (!isOpen || !canEdit) return null;

    const handleSave = async () => {
        setError("");
        setSaving(true);
        try {
            if (visibility !== (room.visibility ?? "private")) {
                await api.patch(`/rooms/${room._id}/visibility`, {
                    visibility,
                });
            }
            const { data } = await api.put(`/rooms/${room._id}`, {
                name,
                description,
            });
            onRoomUpdated(data);
            setSaving(false);
        } catch (err: unknown) {
            setSaving(false);
            setError(getErrorMessage(err, t("group.saveError")));
        }
    };

    const handleAddMember = async (userId: string) => {
        setError("");
        try {
            const { data } = await api.post(`/rooms/${room._id}/members`, {
                userId,
            });
            onRoomUpdated(data);
            setResults((prev) => prev.filter((r) => r._id !== userId));
            setQuery("");
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("group.addMemberError")));
        }
    };

    const handleRemoveMember = async (userId: string) => {
        setError("");
        try {
            const { data } = await api.delete(
                `/rooms/${room._id}/members/${userId}`,
            );
            onRoomUpdated(data);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("group.removeMemberError")));
        }
    };

    const handlePromoteAdmin = async (userId: string) => {
        setError("");
        try {
            const { data } = await api.post(`/rooms/${room._id}/admins`, {
                userId,
            });
            onRoomUpdated(data);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("group.promoteError")));
        }
    };

    const handleDemoteAdmin = async (userId: string) => {
        setError("");
        try {
            const { data } = await api.delete(
                `/rooms/${room._id}/admins/${userId}`,
            );
            onRoomUpdated(data);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("group.demoteError")));
        }
    };

    const handleAvatarChange = async (
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            setError(t("group.avatarSizeError"));
            return;
        }

        setAvatarPreview(URL.createObjectURL(file));
        setError("");
        setAvatarLoading(true);

        try {
            const formData = new FormData();
            formData.append("avatar", file);
            const { data } = await api.put(
                `/rooms/${room._id}/avatar`,
                formData,
                {
                    headers: { "Content-Type": "multipart/form-data" },
                },
            );
            onRoomUpdated(data);
            setAvatarPreview(null);
        } catch (err: unknown) {
            setAvatarPreview(null);
            setError(getErrorMessage(err, t("group.avatarUploadError")));
        } finally {
            setAvatarLoading(false);
        }
    };

    const handleRemoveAvatar = async () => {
        setError("");
        setAvatarLoading(true);
        try {
            const { data } = await api.delete(`/rooms/${room._id}/avatar`);
            onRoomUpdated(data);
            setAvatarPreview(null);
        } catch (err: unknown) {
            setError(getErrorMessage(err, t("group.avatarRemoveError")));
        } finally {
            setAvatarLoading(false);
        }
    };

    const { participants } = room;
    const admins = room.admins ?? [];
    const isMemberInSearch = (u: SearchResult) =>
        participants.some((p) => p._id === u._id);
    const isAdminOf = (participantId: string) =>
        participantId !== room.createdBy &&
        admins.some((a) => a._id === participantId);
    const currentAvatar = avatarPreview || room.avatar;

    const visibilityCard = (
        value: "private" | "public",
        title: string,
        hint: string,
    ) => {
        const active = visibility === value;
        return (
            <button
                key={value}
                type="button"
                onClick={() => setVisibility(value)}
                aria-pressed={active}
                className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${focusRingClasses} ${
                    active
                        ? "border-primary/50 bg-primary/10 shadow-sm hover:border-primary"
                        : "border-outline-variant bg-surface-container-low hover:border-outline"
                }`}
            >
                <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                        <span
                            className={`text-xs font-semibold ${
                                active
                                    ? "text-on-surface"
                                    : "text-on-surface-variant"
                            }`}
                        >
                            {title}
                        </span>
                        {active && (
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        )}
                    </span>
                    <span className="block truncate text-[10px] leading-tight text-on-surface-variant">
                        {hint}
                    </span>
                </span>
            </button>
        );
    };

    return (
        <>
            <Modal
                open={isOpen}
                onClose={onClose}
                label={t("group.settingsAria")}
                panelClassName="w-full max-w-xl max-h-[90vh] gap-5 overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-on-surface shadow-2xl shadow-black/40"
            >
                <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-primary/60 to-transparent"
                />

                <header className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
                            <svg
                                className="h-5 w-5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path
                                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                />
                                <path
                                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.8}
                                />
                            </svg>
                        </div>
                        <div>
                            <h2 className="text-xl font-bold tracking-tight text-on-surface">
                                {t("group.settingsTitle")}
                            </h2>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                                {t("group.settingsSubtitle")}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        title={t("group.closeWithEsc")}
                        className={`group inline-flex h-11 w-11 items-center justify-center gap-1.5 rounded-lg text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
                    >
                        <kbd className="rounded border border-outline-variant bg-surface-container px-1.5 py-0.5 font-mono text-[10px] uppercase text-on-surface-variant group-hover:text-on-surface">
                            esc
                        </kbd>
                        <svg
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path
                                d="M6 18L18 6M6 6l12 12"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                            />
                        </svg>
                    </button>
                </header>

                <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
                    {error && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                            {error}
                        </div>
                    )}

                    <div className="flex items-center gap-4">
                        <div className="shrink-0">
                            <Avatar
                                src={currentAvatar}
                                name={room.name}
                                size="lg"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={avatarLoading}
                                className={`inline-flex min-h-11 items-center rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-50 ${focusRingClasses}`}
                            >
                                {avatarLoading
                                    ? t("group.uploading")
                                    : t("group.changePhoto")}
                            </button>
                            {room.avatar && (
                                <button
                                    type="button"
                                    onClick={handleRemoveAvatar}
                                    disabled={avatarLoading}
                                    className={`inline-flex min-h-11 items-center rounded-lg bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/20 disabled:opacity-50 dark:text-red-400 ${focusRingClasses}`}
                                >
                                    {t("group.removePhoto")}
                                </button>
                            )}
                            <input
                                ref={fileInputRef}
                                type="file"
                                name="avatar"
                                id="group-settings-avatar"
                                accept="image/*"
                                onChange={handleAvatarChange}
                                className="hidden"
                            />
                        </div>
                    </div>

                    {isCreator && (
                        <div>
                            <div className="mb-1.5 flex items-center justify-between">
                                <label
                                    htmlFor="groupSettingsName"
                                    className="text-[11px] font-semibold uppercase tracking-wider text-on-surface"
                                >
                                    {t("group.groupName")}
                                </label>
                                <span className="font-mono text-[10px] text-on-surface-variant">
                                    {name.length}/50
                                </span>
                            </div>
                            <input
                                type="text"
                                name="name"
                                id="groupSettingsName"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                maxLength={50}
                                autoComplete="off"
                                className={`min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface shadow-sm transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                            />
                        </div>
                    )}

                    <div>
                        <label
                            htmlFor="groupSettingsDescription"
                            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                        >
                            {t("group.description")}
                        </label>
                        <textarea
                            name="description"
                            id="groupSettingsDescription"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            maxLength={200}
                            rows={2}
                            placeholder={t("group.descriptionPlaceholder")}
                            className={`min-h-11 w-full resize-none rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm text-on-surface transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                        />
                    </div>

                    <div>
                        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                            {t("group.privacy")}
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                            {visibilityCard(
                                "private",
                                t("group.private"),
                                t("group.privateHint"),
                            )}
                            {visibilityCard(
                                "public",
                                t("group.public"),
                                t("group.publicHint"),
                            )}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label
                            htmlFor="settingsAddMemberSearch"
                            className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface"
                        >
                            {t("group.addMember")}
                        </label>
                        <div className="relative">
                            <svg
                                className="absolute left-3.5 top-3 h-4 w-4 text-primary"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path
                                    d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                />
                            </svg>
                            <input
                                ref={inputRef}
                                type="text"
                                name="search"
                                id="settingsAddMemberSearch"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={t("group.searchPlaceholder")}
                                maxLength={50}
                                autoComplete="off"
                                className={`min-h-11 w-full rounded-xl border border-primary/40 bg-surface-container-low py-2 pl-9 pr-4 text-xs text-on-surface transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                            />
                        </div>
                        {loading && (
                            <p className="px-1 text-xs text-on-surface-variant">
                                {t("group.searching")}
                            </p>
                        )}
                        {results.length > 0 && (
                            <div className="custom-scrollbar max-h-40 divide-y divide-outline-variant/60 overflow-hidden overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-low">
                                {results.map((u) => {
                                    const member = isMemberInSearch(u);
                                    return (
                                        <div
                                            key={u._id}
                                            onClick={() =>
                                                !member &&
                                                handleAddMember(u._id)
                                            }
                                            className={`flex min-h-11 items-center justify-between px-3 py-2 transition ${
                                                member
                                                    ? "cursor-not-allowed opacity-50"
                                                    : "cursor-pointer hover:bg-primary/10"
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <Avatar
                                                    src={u.avatar}
                                                    name={u.name}
                                                    size="sm"
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate text-xs font-semibold text-on-surface">
                                                        {u.name}
                                                    </p>
                                                    <p className="truncate font-mono text-[11px] text-on-surface-variant">
                                                        #{u.publicId}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="shrink-0 text-[11px] text-primary">
                                                {member
                                                    ? t("group.alreadyMember")
                                                    : t("group.add")}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div>
                        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                            {t("group.participantsCount", {
                                count: participants.length,
                            })}
                        </span>
                        <ul className="divide-y divide-outline-variant/60 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low">
                            {participants.map((p: PublicUser) => (
                                <li
                                    key={p._id}
                                    className="flex items-center gap-3 px-3 py-2"
                                >
                                    <Avatar
                                        src={p.avatar}
                                        name={p.name}
                                        size="sm"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-xs font-semibold text-on-surface">
                                            {p.name}
                                        </p>
                                        {p._id === room.createdBy ? (
                                            <p className="text-[11px] text-primary">
                                                {t("group.creator")}
                                            </p>
                                        ) : isAdminOf(p._id) ? (
                                            <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                                {t("group.admin")}
                                            </p>
                                        ) : (
                                            <p className="text-[11px] text-on-surface-variant">
                                                {t("group.member")}
                                            </p>
                                        )}
                                    </div>
                                    {isCreator && p._id !== user?._id && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleRemoveMember(p._id)
                                            }
                                            className={`inline-flex h-11 w-11 items-center justify-center rounded-lg p-1 text-on-surface-variant transition-colors hover:text-red-600 dark:hover:text-red-400 ${focusRingClasses}`}
                                            title={t("group.removeFromGroup")}
                                        >
                                            <svg
                                                className="h-4 w-4"
                                                fill="none"
                                                stroke="currentColor"
                                                viewBox="0 0 24 24"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={2}
                                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                                />
                                            </svg>
                                        </button>
                                    )}
                                    {isCreator &&
                                        p._id !== user?._id &&
                                        p._id !== room.createdBy &&
                                        (isAdminOf(p._id) ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleDemoteAdmin(p._id)
                                                }
                                                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg p-1 text-on-surface-variant transition-colors hover:text-amber-600 dark:hover:text-amber-400 ${focusRingClasses}`}
                                                title={t("group.demoteAdmin")}
                                            >
                                                <svg
                                                    className="h-4 w-4"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    viewBox="0 0 24 24"
                                                    aria-hidden="true"
                                                >
                                                    <path
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        strokeWidth={2}
                                                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                                                    />
                                                </svg>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handlePromoteAdmin(p._id)
                                                }
                                                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg p-1 text-on-surface-variant transition-colors hover:text-primary ${focusRingClasses}`}
                                                title={t("group.promoteAdmin")}
                                            >
                                                <svg
                                                    className="h-4 w-4"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    viewBox="0 0 24 24"
                                                    aria-hidden="true"
                                                >
                                                    <path
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        strokeWidth={2}
                                                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                                                    />
                                                </svg>
                                            </button>
                                        ))}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {isCreator && (
                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={() => setDeleteConfirm(true)}
                                className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/20 dark:text-red-400 ${focusRingClasses}`}
                            >
                                {t("group.deleteGroup")}
                            </button>
                        </div>
                    )}
                </div>

                <footer className="mt-2 flex items-center justify-between border-t border-outline-variant pt-4">
                    <span className="hidden text-xs text-on-surface-variant sm:inline-block">
                        {t("group.pressEscPrefix")}{" "}
                        <kbd className="rounded border border-outline-variant bg-surface-container px-1 py-0.5 font-mono text-[10px] text-on-surface-variant">
                            esc
                        </kbd>{" "}
                        {t("group.pressEscSuffix")}
                    </span>
                    <div className="ml-auto flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
                        >
                            {t("group.closeAction")}
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={
                                saving || (isCreator && name.trim().length < 2)
                            }
                            className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-xs font-semibold shadow-lg shadow-primary/20 transition duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                        >
                            {saving
                                ? t("common:actions.saving")
                                : t("group.saveChanges")}
                        </button>
                    </div>
                </footer>
            </Modal>
            <ConfirmDialog
                isOpen={deleteConfirm}
                title={t("group.deleteConfirmTitle")}
                message={t("group.deleteConfirmMessage", {
                    name: room.name,
                })}
                confirmLabel={t("group.deleteConfirmLabel")}
                danger
                onCancel={() => setDeleteConfirm(false)}
                onConfirm={() => {
                    setDeleteConfirm(false);
                    onRoomDeleted(room._id);
                }}
            />
        </>
    );
}
