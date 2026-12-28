import { useTranslation } from "react-i18next";
import Dialog from "../../../components/ui/Dialog";
import Avatar from "../../../components/ui/Avatar";
import Icon from "../../../components/ui/Icon";
import { interestLabel } from "../../../i18n/catalogs";
import { FOCUS_RING } from "../../discover/utils";
import { useGroupPreview } from "../hooks/useGroupPreview";

interface GroupPreviewDialogProps {
    groupId: string | null;
    joining: boolean;
    onClose: () => void;
    onJoin: (groupId: string) => void;
}

export default function GroupPreviewDialog({
    groupId,
    joining,
    onClose,
    onJoin,
}: GroupPreviewDialogProps) {
    const { t } = useTranslation("discover");
    const { preview, loading, error, retry } = useGroupPreview(groupId);

    const footer = (
        <>
            <button
                type="button"
                onClick={onClose}
                className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-outline-variant px-4 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-low    ${FOCUS_RING}`}
            >
                {t("groups.preview.close")}
            </button>
            {preview && (
                <button
                    type="button"
                    onClick={() => onJoin(preview._id)}
                    disabled={joining}
                    aria-busy={joining}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-primary-border bg-primary-soft px-4 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60     ${FOCUS_RING}`}
                >
                    {joining && (
                        <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                        />
                    )}
                    {joining
                        ? t("groups.preview.joining")
                        : preview.isMember
                          ? t("groups.preview.open")
                          : t("groups.preview.join")}
                </button>
            )}
        </>
    );

    return (
        <Dialog
            open={groupId !== null}
            title={preview?.name ?? t("groups.preview.title")}
            icon={<Icon name="groups" className="text-base" />}
            maxWidth="lg"
            onClose={onClose}
            footer={footer}
        >
            {loading && (
                <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center justify-center gap-2 py-10 text-xs text-on-surface-variant "
                >
                    <span
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                    />
                    {t("groups.preview.loading")}
                </div>
            )}

            {!loading && error && (
                <div className="py-8 text-center">
                    <p
                        role="alert"
                        className="text-sm text-error "
                    >
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={retry}
                        className={`mt-3 inline-flex min-h-11 items-center rounded-xl border border-outline-variant px-4 text-xs font-medium text-on-surface hover:bg-surface-container-low    ${FOCUS_RING}`}
                    >
                        {t("common:actions.retry")}
                    </button>
                </div>
            )}

            {!loading && !error && preview && (
                <div className="space-y-5">
                    <div className="flex items-start gap-3.5">
                        <Avatar
                            src={preview.avatar}
                            name={preview.name}
                            size="card"
                        />
                        <div className="min-w-0 space-y-1">
                            <p className="text-sm font-medium text-on-surface ">
                                {t("groups.card.participants", {
                                    count: preview.participantCount,
                                })}
                            </p>
                            <p className="text-xs text-primary ">
                                {t("groups.preview.online", {
                                    count: preview.onlineCount,
                                })}
                            </p>
                        </div>
                    </div>

                    <section className="space-y-1">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant ">
                            {t("groups.preview.description")}
                        </h3>
                        <p className="text-sm text-pretty text-on-surface ">
                            {preview.description ||
                                t("groups.preview.noDescription")}
                        </p>
                    </section>

                    {preview.interests.length > 0 && (
                        <section className="space-y-1.5">
                            <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant ">
                                {t("groups.preview.interests")}
                            </h3>
                            <ul className="flex flex-wrap gap-1.5">
                                {preview.interests.map((id) => (
                                    <li
                                        key={id}
                                        className="inline-flex items-center rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs text-on-surface   "
                                    >
                                        {interestLabel(id)}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    <section className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant ">
                                {t("groups.preview.members")}
                            </h3>
                            <span className="font-geist text-xs text-on-surface-variant ">
                                {t("groups.preview.membersCount", {
                                    count: preview.members.length,
                                })}
                            </span>
                        </div>
                        {preview.members.length === 0 ? (
                            <p className="text-xs text-on-surface-variant ">
                                {t("groups.preview.noMembers")}
                            </p>
                        ) : (
                            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {preview.members.map((member) => (
                                    <li
                                        key={member._id}
                                        className="flex min-w-0 items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2  "
                                    >
                                        <Avatar
                                            src={member.avatar}
                                            name={member.name}
                                            size="sm"
                                        />
                                        <div className="min-w-0">
                                            <p className="truncate text-xs font-semibold text-on-surface ">
                                                {member.name}
                                            </p>
                                            {member.status && (
                                                <p className="truncate text-xs text-on-surface-variant ">
                                                    {member.status}
                                                </p>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            )}
        </Dialog>
    );
}
