import { cardPaddingClasses, cardSurfaceClasses } from "../../../components/ui/cardStyles";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    getInterestOption,
    INTEREST_CATEGORIES,
    INTEREST_OPTIONS,
    MAX_INTERESTS,
} from "@shared/interests";
import { interestCategoryLabel, interestLabel } from "../../../i18n/catalogs";
import type { ProfileSectionEditor } from "../hooks/useProfileSectionEditor";
import { filterOptions } from "../../../utils/options";
import OptionSearch from "../../../components/ui/OptionSearch";
import InlineEditActions from "./inline/InlineEditActions";
import InlineEditButton from "./inline/InlineEditButton";

interface ProfileInterestsCardProps {
    interests?: string[];
    isSelf: boolean;
    editor?: ProfileSectionEditor;
}

const chipClass = (selected: boolean) =>
    `inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
        selected
            ? "border-primary-border bg-primary-soft text-primary   "
            : "border-outline-variant bg-surface-container text-on-surface-variant hover:border-primary-border hover:text-primary    "
    }`;

function InterestChip({
    id,
    selected,
    disabled,
    onToggle,
}: {
    id: string;
    selected: boolean;
    disabled: boolean;
    onToggle: () => void;
}) {
    const option = getInterestOption(id);
    if (!option) return null;

    return (
        <button
            type="button"
            onClick={onToggle}
            disabled={disabled}
            aria-pressed={selected}
            className={chipClass(selected)}
        >
            <span aria-hidden="true">{option.emoji}</span>
            {interestLabel(option.id)}
        </button>
    );
}

function InterestsEditor({
    interests,
    editor,
}: {
    interests: string[];
    editor: ProfileSectionEditor;
}) {
    const { t } = useTranslation("profile");
    const [draft, setDraft] = useState(interests);
    const [query, setQuery] = useState("");
    const [localError, setLocalError] = useState<string | null>(null);

    const toggle = (id: string) => {
        if (draft.includes(id)) {
            setLocalError(null);
            setDraft((current) =>
                current.filter((interest) => interest !== id),
            );
            return;
        }

        if (draft.length >= MAX_INTERESTS) {
            setLocalError(t("interestsCard.maxError", { max: MAX_INTERESTS }));
            return;
        }

        setLocalError(null);
        setDraft((current) => [...current, id]);
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        await editor.save({ interests: draft });
    };

    const available = filterOptions(INTEREST_OPTIONS, query).filter(
        (option) => !draft.includes(option.id),
    );
    const groups = INTEREST_CATEGORIES.map((category) => ({
        category,
        options: available.filter((option) => option.category === category),
    })).filter((group) => group.options.length > 0);

    return (
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-3">
            <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                    <OptionSearch
                        value={query}
                        onChange={setQuery}
                        placeholder={t("interestsCard.searchPlaceholder")}
                        label={t("interestsCard.searchLabel")}
                    />
                </div>
                <span className="shrink-0 text-xs text-on-surface-variant ">
                    {draft.length}/{MAX_INTERESTS}
                </span>
            </div>

            {draft.length > 0 && (
                <div className="mt-3">
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-primary ">
                        {t("interestsCard.selected")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {draft.map((id) => (
                            <InterestChip
                                key={id}
                                id={id}
                                selected
                                disabled={editor.saving}
                                onToggle={() => toggle(id)}
                            />
                        ))}
                    </div>
                </div>
            )}

            <div className="mt-3 max-h-64 space-y-3 overflow-y-auto pr-1 custom-scrollbar">
                {groups.map((group) => (
                    <div key={group.category}>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant ">
                            {interestCategoryLabel(group.category)}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {group.options.map((option) => (
                                <InterestChip
                                    key={option.id}
                                    id={option.id}
                                    selected={false}
                                    disabled={editor.saving}
                                    onToggle={() => toggle(option.id)}
                                />
                            ))}
                        </div>
                    </div>
                ))}

                {groups.length === 0 && (
                    <p className="rounded-lg border border-dashed border-outline-variant p-3 text-center text-xs text-on-surface-variant  ">
                        {t("interestsCard.emptySearch", { query })}
                    </p>
                )}
            </div>

            <InlineEditActions
                saving={editor.saving}
                error={localError ?? editor.error}
                onCancel={editor.cancel}
                submitLabel={t("interestsCard.save")}
            />
        </form>
    );
}

export default function ProfileInterestsCard({
    interests = [],
    isSelf,
    editor,
}: ProfileInterestsCardProps) {
    const { t } = useTranslation("profile");
    const triggerRef = useRef<HTMLButtonElement>(null);
    const emptyTriggerRef = useRef<HTMLButtonElement>(null);
    const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
    const wasEditing = useRef(false);
    const editing = Boolean(
        isSelf && editor?.canEdit && editor.isEditing("interests"),
    );
    const options = interests
        .map((id) => getInterestOption(id))
        .filter((option): option is NonNullable<typeof option> =>
            Boolean(option),
        );

    useEffect(() => {
        if (editing) {
            wasEditing.current = true;
            return;
        }
        if (wasEditing.current) {
            wasEditing.current = false;
            lastTriggerRef.current?.focus();
        }
    }, [editing]);

    const openEditor = (fromEmpty = false) => {
        lastTriggerRef.current = fromEmpty
            ? emptyTriggerRef.current
            : triggerRef.current;
        editor?.start("interests");
    };

    const editDisabled = Boolean(
        editor &&
            (editor.saving ||
                (editor.active && editor.active !== "interests")),
    );

    return (
        <section
            aria-label={t("interestsCard.aria")}
            className={`${cardSurfaceClasses} ${cardPaddingClasses}`}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5 text-primary "
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                        />
                    </svg>
                    <h2 className="text-base font-bold text-on-surface ">
                        {t("interestsCard.title")}
                    </h2>
                </div>
                <div className="flex items-center gap-2">
                    {!editing && (
                        <span className="text-xs text-on-surface-variant ">
                            {t("interestsCard.count", {
                                count: options.length,
                                max: MAX_INTERESTS,
                            })}
                        </span>
                    )}
                    {isSelf && editor?.canEdit && !editing && (
                        <InlineEditButton
                            ref={triggerRef}
                            label={t("interestsCard.editLabel")}
                            expanded={editing}
                            disabled={editDisabled}
                            onClick={() => openEditor(false)}
                        />
                    )}
                </div>
            </div>

            {editing && editor ? (
                <InterestsEditor interests={interests} editor={editor} />
            ) : options.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                    {options.map((option) => (
                        <li
                            key={option.id}
                            className="flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-sm text-on-surface shadow-sm   "
                        >
                            <span aria-hidden="true" className="text-base">
                                {option.emoji}
                            </span>
                            <span className="font-medium">
                                {interestLabel(option.id)}
                            </span>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="mt-3 rounded-xl border border-dashed border-outline-variant p-4 text-center ">
                    <p className="text-xs text-on-surface-variant ">
                        {isSelf
                            ? t("interestsCard.emptySelf", {
                                  max: MAX_INTERESTS,
                              })
                            : t("interestsCard.emptyOther")}
                    </p>
                    {isSelf && editor?.canEdit && (
                        <button
                            ref={emptyTriggerRef}
                            type="button"
                            onClick={() => openEditor(true)}
                            disabled={editDisabled}
                            className="mt-2 inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-50 "
                        >
                            {t("interestsCard.select")}
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}
