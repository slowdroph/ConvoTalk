import { cardPaddingClasses, cardSurfaceClasses } from "../../../components/ui/cardStyles";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ProfileSectionEditor } from "../hooks/useProfileSectionEditor";
import InlineEditActions from "./inline/InlineEditActions";
import InlineEditButton from "./inline/InlineEditButton";

const MAX_BIO = 1000;

interface ProfileAboutCardProps {
    bio?: string;
    isSelf: boolean;
    editor?: ProfileSectionEditor;
}

function BioEditor({
    bio,
    editor,
}: {
    bio: string;
    editor: ProfileSectionEditor;
}) {
    const { t } = useTranslation("profile");
    const [draft, setDraft] = useState(bio);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        await editor.save({ bio: draft.trim() });
    };

    return (
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-3">
            <div className="mb-1.5 flex items-center justify-end">
                <span
                    className={`text-xs ${
                        draft.length >= MAX_BIO
                            ? "text-error"
                            : "text-on-surface-variant "
                    }`}
                >
                    {draft.length}/{MAX_BIO}
                </span>
            </div>
            <textarea
                aria-label={t("about.textareaAria")}
                value={draft}
                onChange={(event) =>
                    setDraft(event.target.value.slice(0, MAX_BIO))
                }
                rows={5}
                maxLength={MAX_BIO}
                disabled={editor.saving}
                placeholder={t("about.placeholder")}
                className="min-h-11 w-full resize-none rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            />
            <InlineEditActions
                saving={editor.saving}
                error={editor.error}
                onCancel={editor.cancel}
                submitLabel={t("about.submit")}
            />
        </form>
    );
}

export default function ProfileAboutCard({
    bio = "",
    isSelf,
    editor,
}: ProfileAboutCardProps) {
    const { t } = useTranslation("profile");
    const triggerRef = useRef<HTMLButtonElement>(null);
    const wasEditing = useRef(false);
    const editing = Boolean(
        isSelf && editor?.canEdit && editor.isEditing("bio"),
    );

    useEffect(() => {
        if (editing) {
            wasEditing.current = true;
            return;
        }
        if (wasEditing.current) {
            wasEditing.current = false;
            triggerRef.current?.focus();
        }
    }, [editing]);

    return (
        <section
            aria-label={t("about.aria")}
            className={`${cardSurfaceClasses} ${cardPaddingClasses}`}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant ">
                        {t("about.badge")}
                    </span>
                </div>
                {isSelf && editor?.canEdit && !editing ? (
                    <InlineEditButton
                        ref={triggerRef}
                        label={t("about.editLabel")}
                        expanded={editing}
                        disabled={
                            editor.saving ||
                            Boolean(editor.active && editor.active !== "bio")
                        }
                        onClick={() => editor.start("bio")}
                    />
                ) : null}
            </div>

            <h2 className="mt-1 text-base font-bold text-on-surface ">
                {t("about.title")}
            </h2>

            {editing && editor ? (
                <BioEditor bio={bio} editor={editor} />
            ) : (
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface ">
                    {bio.trim() ||
                        (isSelf
                            ? t("about.emptySelf")
                            : t("about.emptyOther"))}
                </p>
            )}
        </section>
    );
}
