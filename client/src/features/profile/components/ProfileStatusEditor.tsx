import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { primaryActionClasses } from "../../../components/ui/buttonStyles";
import { useTranslation } from "react-i18next";
import type { ProfileSectionEditor } from "../hooks/useProfileSectionEditor";
import InlineEditButton from "./inline/InlineEditButton";

const MAX_STATUS = 100;

interface ProfileStatusEditorProps {
    status?: string;
    editor?: ProfileSectionEditor;
    inputRef?: RefObject<HTMLInputElement | null>;
}

function StatusForm({
    status,
    editor,
    inputRef,
}: {
    status: string;
    editor: ProfileSectionEditor;
    inputRef?: RefObject<HTMLInputElement | null>;
}) {
    const { t } = useTranslation("profile");
    const [draft, setDraft] = useState(status);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        await editor.save({ status: draft.trim() });
    };

    return (
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-1">
            <div className="flex items-center gap-1.5">
                <input
                    ref={inputRef}
                    type="text"
                    aria-label={t("status.aria")}
                    value={draft}
                    onChange={(event) =>
                        setDraft(event.target.value.slice(0, MAX_STATUS))
                    }
                    maxLength={MAX_STATUS}
                    disabled={editor.saving}
                    placeholder={t("status.placeholder")}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant focus:border-primary focus:outline-none disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                />
                <button
                    type="submit"
                    disabled={editor.saving}
                    aria-label={t("status.save")}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${primaryActionClasses}`}
                >
                    {editor.saving ? (
                        <span className="block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : (
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-3.5 w-3.5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            aria-hidden="true"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2.5}
                                d="M5 13l4 4L19 7"
                            />
                        </svg>
                    )}
                </button>
                <button
                    type="button"
                    onClick={editor.cancel}
                    disabled={editor.saving}
                    aria-label={t("status.cancel")}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-3.5 w-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2.5}
                            d="M6 18L18 6M6 6l12 12"
                        />
                    </svg>
                </button>
            </div>
            {editor.error && (
                <p
                    role="alert"
                    className="mt-1.5 rounded-lg border border-error-border bg-error-surface px-2.5 py-1.5 text-xs text-error "
                >
                    {editor.error}
                </p>
            )}
        </form>
    );
}

export default function ProfileStatusEditor({
    status = "",
    editor,
    inputRef,
}: ProfileStatusEditorProps) {
    const { t } = useTranslation("profile");
    const triggerRef = useRef<HTMLButtonElement>(null);
    const wasEditing = useRef(false);
    const editing = Boolean(editor?.canEdit && editor.isEditing("status"));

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

    if (editing && editor) {
        return (
            <StatusForm
                status={status}
                editor={editor}
                inputRef={inputRef}
            />
        );
    }

    if (!status && !editor) return null;

    return (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-on-surface-variant ">
            <span
                className={`min-w-0 break-words ${
                    status ? "" : "italic text-on-surface-variant "
                }`}
            >
                {status || t("status.empty")}
            </span>
            {editor?.canEdit && (
                <InlineEditButton
                    ref={triggerRef}
                    label={t("status.editLabel")}
                    expanded={editing}
                    disabled={
                        editor.saving ||
                        Boolean(editor.active && editor.active !== "status")
                    }
                    onClick={() => editor.start("status")}
                />
            )}
        </div>
    );
}
