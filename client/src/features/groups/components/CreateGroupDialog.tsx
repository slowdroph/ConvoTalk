import { useState, useRef, useEffect, useCallback } from "react";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import { INTEREST_OPTIONS } from "@shared/interests";
import api from "../../../services/api";
import { getErrorMessage } from "../../../utils/errors";
import { filterOptions } from "../../../utils/options";
import { interestLabel } from "../../../i18n/catalogs";
import Avatar from "../../../components/ui/Avatar";
import Modal from "../../../components/ui/Modal";
import { createGroup, uploadGroupAvatar } from "../services/groupsApi";
import { MAX_GROUP_FILTER_INTERESTS } from "../utils";

interface SearchResult {
    _id: string;
    name: string;
    publicId: string;
    avatar?: string;
    status?: string;
}

type Visibility = "private" | "public";

interface CreateGroupDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onCreated: (roomId: string) => void;
}

export default function CreateGroupDialog({
    isOpen,
    onClose,
    onCreated,
}: CreateGroupDialogProps) {
    const { t } = useTranslation("chat");
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<SearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState<SearchResult[]>([]);
    const [visibility, setVisibility] = useState<Visibility>("private");
    const [interests, setInterests] = useState<string[]>([]);
    const [interestQuery, setInterestQuery] = useState("");
    const [photo, setPhoto] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [creating, setCreating] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const search = useCallback(async (term: string) => {
        if (term.trim().length < 3) {
            setResults([]);
            return;
        }
        if (term.includes("@")) {
            setResults([]);
            setError(t("sidebar.emailSearchDisabled"));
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
    }, [t]);

    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
    if (prevIsOpen !== isOpen) {
        setPrevIsOpen(isOpen);
        if (isOpen) {
            setName("");
            setDescription("");
            setQuery("");
            setResults([]);
            setSelected([]);
            setVisibility("private");
            setInterests([]);
            setInterestQuery("");
            setPhoto(null);
            setPhotoPreview(null);
            setError("");
        }
    }

    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => search(query), 300);
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [query, search]);

    useEffect(() => {
        return () => {
            if (photoPreview) URL.revokeObjectURL(photoPreview);
        };
    }, [photoPreview]);

    if (!isOpen) return null;

    const isSelected = (id: string) => selected.some((s) => s._id === id);

    const toggleUser = (u: SearchResult) => {
        setSelected((prev) =>
            prev.some((s) => s._id === u._id)
                ? prev.filter((s) => s._id !== u._id)
                : [...prev, u],
        );
    };

    const toggleInterest = (id: string) => {
        setInterests((prev) => {
            if (prev.includes(id)) {
                return prev.filter((value) => value !== id);
            }
            if (prev.length >= MAX_GROUP_FILTER_INTERESTS) return prev;
            return [...prev, id];
        });
    };

    const interestOptions = INTEREST_OPTIONS.map((interest) => ({
        id: interest.id,
        emoji: interest.emoji,
        label: interestLabel(interest.id),
    }));
    const availableInterests = filterOptions(
        interestOptions,
        interestQuery,
    ).filter((option) => !interests.includes(option.id));

    const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            setError(t("createGroup.imageSizeError"));
            return;
        }
        if (photoPreview) URL.revokeObjectURL(photoPreview);
        setPhoto(file);
        setPhotoPreview(URL.createObjectURL(file));
        setError("");
    };

    const handleCreate = async () => {
        if (creating) return;
        setError("");
        setCreating(true);
        try {
            const room = await createGroup({
                name: name.trim(),
                description: description.trim(),
                participantIds: selected.map((s) => s._id),
                visibility,
                interests,
            });

            if (photo) {
                try {
                    await uploadGroupAvatar(room._id, photo);
                } catch {
                    setError(t("createGroup.photoUploadError"));
                }
            }

            setCreating(false);
            onCreated(room._id);
            onClose();
        } catch (err: unknown) {
            setCreating(false);
            setError(getErrorMessage(err, t("createGroup.createError")));
        }
    };

    const canCreate = !creating && name.trim().length >= 2;

    const privacyCard = (
        value: Visibility,
        title: string,
        hint: string,
        icon: React.ReactNode,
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
                <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        active
                            ? "bg-primary/15 text-primary"
                            : "bg-surface-container text-on-surface-variant"
                    }`}
                >
                    {icon}
                </span>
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
        <Modal
            open={isOpen}
            onClose={onClose}
            label={t("createGroup.dialogAria")}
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
                                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                            />
                        </svg>
                    </div>
                    <div>
                        <h2 className="text-xl font-bold tracking-tight text-on-surface">
                            {t("createGroup.title")}
                        </h2>
                        <p className="mt-0.5 text-xs text-on-surface-variant">
                            {t("createGroup.subtitle")}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    title={t("createGroup.closeTitle")}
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
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title={t("createGroup.photoTitle")}
                            className={`group flex h-[60px] w-[60px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-full border border-dashed border-primary/40 bg-surface-container shadow-inner transition hover:border-primary ${focusRingClasses}`}
                        >
                            {photoPreview ? (
                                <img
                                    src={photoPreview}
                                    alt={t("createGroup.photoAlt")}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <>
                                    <svg
                                        className="h-5 w-5 text-primary/80 transition group-hover:text-primary"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.8}
                                        />
                                        <path
                                            d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={1.8}
                                        />
                                    </svg>
                                    <span className="mt-0.5 text-[9px] font-medium tracking-tight text-primary/80">
                                        {t("createGroup.photoLabel")}
                                    </span>
                                </>
                            )}
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            name="group-photo"
                            id="group-photo"
                            accept="image/*"
                            onChange={handlePhotoChange}
                            className="sr-only"
                        />
                    </div>
                    <div className="flex-1">
                        <div className="mb-1.5 flex items-center justify-between">
                            <label
                                htmlFor="group-name"
                                className="text-[11px] font-semibold uppercase tracking-wider text-on-surface"
                            >
                                {t("createGroup.nameLabel")}{" "}
                                <span className="text-primary">*</span>
                            </label>
                            <span className="font-mono text-[10px] text-on-surface-variant">
                                {name.length}/50
                            </span>
                        </div>
                        <input
                            data-autofocus="true"
                            type="text"
                            name="name"
                            id="group-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={50}
                            placeholder={t("createGroup.namePlaceholder")}
                            autoComplete="off"
                            className={`min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface shadow-sm transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                        />
                    </div>
                </div>

                <div>
                    <label
                        htmlFor="group-desc"
                        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                    >
                        {t("createGroup.descriptionLabel")}
                    </label>
                    <textarea
                        name="description"
                        id="group-desc"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        maxLength={200}
                        rows={2}
                        placeholder={t("createGroup.descriptionPlaceholder")}
                        className={`min-h-11 w-full resize-none rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm text-on-surface transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                    />
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                            {t("createGroup.interests")}
                        </span>
                        <span className="font-mono text-[10px] text-on-surface-variant">
                            {interests.length}/{MAX_GROUP_FILTER_INTERESTS}
                        </span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant">
                        {t("createGroup.interestsHint")}
                    </p>
                    {interests.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {interests.map((id) => {
                                const option = INTEREST_OPTIONS.find(
                                    (item) => item.id === id,
                                );
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => toggleInterest(id)}
                                        aria-label={`${t("createGroup.remove")} ${interestLabel(id)}`}
                                        className={`inline-flex min-h-11 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 text-[11px] font-medium text-primary transition hover:bg-primary/20 ${focusRingClasses}`}
                                    >
                                        {option?.emoji && (
                                            <span aria-hidden="true">
                                                {option.emoji}
                                            </span>
                                        )}
                                        {interestLabel(id)}
                                        <span aria-hidden="true">&times;</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <div className="relative">
                        <svg
                            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-primary"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path
                                d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                            />
                        </svg>
                        <input
                            type="text"
                            name="interest-search"
                            value={interestQuery}
                            onChange={(e) => setInterestQuery(e.target.value)}
                            placeholder={t("createGroup.searchInterests")}
                            aria-label={t("createGroup.searchInterests")}
                            maxLength={50}
                            autoComplete="off"
                            className={`min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low py-2 pl-9 pr-3 text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                        />
                    </div>
                    <div className="custom-scrollbar flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-low p-2">
                        {availableInterests.map((option) => {
                            const disabled =
                                interests.length >= MAX_GROUP_FILTER_INTERESTS;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => toggleInterest(option.id)}
                                    disabled={disabled}
                                    className={`inline-flex min-h-11 items-center gap-1 rounded-full border border-outline-variant bg-surface-container px-2.5 text-[11px] text-on-surface-variant transition hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 ${focusRingClasses}`}
                                >
                                    <span aria-hidden="true">
                                        {option.emoji}
                                    </span>
                                    {option.label}
                                </button>
                            );
                        })}
                        {availableInterests.length === 0 && (
                            <p className="w-full py-1 text-center text-[11px] text-on-surface-variant">
                                {t("discover:filters.noOptions")}
                            </p>
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface">
                            {t("createGroup.addParticipants")}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                            {t("createGroup.selected", {
                                count: selected.length,
                            })}
                        </span>
                    </div>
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
                            type="text"
                            name="search"
                            id="addParticipantsSearch"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("createGroup.searchPlaceholder")}
                            maxLength={50}
                            autoComplete="off"
                            className={`min-h-11 w-full rounded-xl border border-primary/40 bg-surface-container-low py-2 pl-9 pr-4 text-xs text-on-surface transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none ${focusRingClasses}`}
                        />
                    </div>

                    {selected.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                            {selected.map((u) => (
                                <span
                                    key={u._id}
                                    className="flex items-center gap-2 rounded-full border border-primary/35 bg-primary/10 py-1 pl-1.5 pr-2.5 text-xs text-primary shadow-sm"
                                >
                                    <Avatar
                                        src={u.avatar}
                                        name={u.name}
                                        size="xs"
                                    />
                                    <span className="max-w-32 truncate text-xs font-medium">
                                        {u.name}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => toggleUser(u)}
                                        title={t("createGroup.remove")}
                                        className={`ml-0.5 inline-flex h-11 min-w-11 items-center justify-center text-primary/80 transition hover:text-on-surface ${focusRingClasses}`}
                                    >
                                        <svg
                                            className="h-3 w-3"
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
                                </span>
                            ))}
                        </div>
                    )}

                    {loading && (
                        <p className="px-1 text-xs text-on-surface-variant">
                            {t("createGroup.searching")}
                        </p>
                    )}

                    {results.length > 0 && (
                        <div className="custom-scrollbar max-h-44 divide-y divide-outline-variant/60 overflow-hidden overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-low">
                            {results.map((u) => {
                                const checked = isSelected(u._id);
                                return (
                                    <div
                                        key={u._id}
                                        onClick={() => toggleUser(u)}
                                        onKeyDown={(event) => {
                                            if (
                                                event.key === "Enter" ||
                                                event.key === " "
                                            ) {
                                                event.preventDefault();
                                                toggleUser(u);
                                            }
                                        }}
                                        role="checkbox"
                                        aria-checked={checked}
                                        tabIndex={0}
                                        className={`flex min-h-11 cursor-pointer items-center justify-between px-3 py-2 transition hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring`}
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <Avatar
                                                src={u.avatar}
                                                name={u.name}
                                                size="sm"
                                            />
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="truncate text-xs font-semibold text-on-surface">
                                                        {u.name}
                                                    </span>
                                                    <span
                                                        className={`shrink-0 rounded border px-1 font-mono text-[10px] ${
                                                            checked
                                                                ? "border-primary/30 bg-primary/10 text-primary"
                                                                : "border-outline-variant bg-surface-container text-on-surface-variant"
                                                        }`}
                                                    >
                                                        #{u.publicId}
                                                    </span>
                                                </div>
                                                <p className="truncate font-mono text-[11px] text-on-surface-variant">
                                                    #{u.publicId}
                                                </p>
                                            </div>
                                        </div>
                                        <span
                                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                                                checked
                                                    ? "border-primary bg-primary/20 text-primary"
                                                    : "border-outline-variant text-transparent"
                                            }`}
                                        >
                                            <svg
                                                className="h-3.5 w-3.5"
                                                fill="none"
                                                stroke="currentColor"
                                                viewBox="0 0 24 24"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    d="M5 13l4 4L19 7"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={2.5}
                                                />
                                            </svg>
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {query.trim().length > 0 &&
                        !loading &&
                        results.length === 0 && (
                            <p className="px-1 text-xs text-on-surface-variant">
                                {t("createGroup.noUsers")}
                            </p>
                        )}
                </div>

                <div>
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        {t("createGroup.privacy")}
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                        {privacyCard(
                            "private",
                            t("createGroup.private"),
                            t("createGroup.privateHint"),
                            <svg
                                className="h-3.5 w-3.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path
                                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                />
                            </svg>,
                        )}
                        {privacyCard(
                            "public",
                            t("createGroup.public"),
                            t("createGroup.publicHint"),
                            <svg
                                className="h-3.5 w-3.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path
                                    d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                />
                            </svg>,
                        )}
                    </div>
                </div>
            </div>

            <footer className="mt-2 flex items-center justify-between border-t border-outline-variant pt-4">
                <span className="hidden text-xs text-on-surface-variant sm:inline-block">
                    {t("createGroup.escHint")}
                </span>
                <div className="ml-auto flex items-center gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
                    >
                        {t("createGroup.cancel")}
                    </button>
                    <button
                        type="button"
                        onClick={handleCreate}
                        disabled={!canCreate}
                        className={`flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold shadow-lg shadow-primary/20 transition duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                    >
                        <svg
                            className="h-3.5 w-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path
                                d="M12 4v16m8-8H4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2.5}
                            />
                        </svg>
                        <span>
                            {creating
                                ? t("createGroup.creating")
                                : t("createGroup.create")}
                        </span>
                    </button>
                </div>
            </footer>
        </Modal>
    );
}
