import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/errors";
import Avatar from "../ui/Avatar";
import ConfirmDialog from "../ui/ConfirmDialog";
import Modal from "../ui/Modal";
import { focusRingClasses } from "../ui/buttonStyles";
import type { Room, PublicUser } from "../../types";

interface GroupInfoModalProps {
    isOpen: boolean;
    room: Room;
    currentUserId: string | null;
    onClose: () => void;
    onLeft: (roomId: string) => void;
}

export default function GroupInfoModal({
    isOpen,
    room,
    currentUserId,
    onClose,
    onLeft,
}: GroupInfoModalProps) {
    const { t } = useTranslation("chat");
    const navigate = useNavigate();
    const [leaving, setLeaving] = useState(false);
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [error, setError] = useState("");

    if (!isOpen) return null;

    const participants = room.participants ?? [];
    const admins = room.admins ?? [];
    const isCreator = !!currentUserId && room.createdBy === currentUserId;
    const otherAdmins = admins.filter((a) => a._id !== currentUserId);
    const creatorBlocked =
        isCreator && (participants.length <= 1 || otherAdmins.length === 0);

    const roleOf = (p: PublicUser): "creator" | "admin" | "member" => {
        if (p._id === room.createdBy) return "creator";
        if (admins.some((a) => a._id === p._id)) return "admin";
        return "member";
    };

    const handleLeave = async () => {
        if (leaving || creatorBlocked) return;
        setLeaving(true);
        setError("");
        try {
            await api.post(`/rooms/${room._id}/leave`);
            setConfirmLeave(false);
            setLeaving(false);
            onLeft(room._id);
            onClose();
        } catch (err: unknown) {
            setLeaving(false);
            setConfirmLeave(false);
            setError(getErrorMessage(err, t("group.leaveError")));
        }
    };

    return (
        <>
            <Modal
                open={isOpen}
                onClose={onClose}
                label={t("group.infoAria")}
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
                                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                />
                            </svg>
                        </div>
                        <div>
                            <h2 className="text-xl font-bold tracking-tight text-on-surface">
                                {t("group.infoTitle")}
                            </h2>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                                {t("group.infoSubtitle")}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        title={t("group.closeWithEsc")}
                        className={`group flex items-center gap-1.5 rounded-lg p-1.5 text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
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
                                src={room.avatar}
                                name={room.name}
                                size="lg"
                            />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h3 className="truncate text-base font-bold text-on-surface">
                                    {room.name}
                                </h3>
                                <span
                                    className={`shrink-0 rounded border px-1.5 py-0.2 font-mono text-[10px] ${
                                        (room.visibility ?? "private") ===
                                        "public"
                                            ? "border-primary/30 bg-primary/10 text-primary"
                                            : "border-outline-variant bg-surface-container text-on-surface-variant"
                                    }`}
                                >
                                    {(room.visibility ?? "private") ===
                                    "public"
                                        ? t("group.publicBadge")
                                        : t("group.privateBadge")}
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-on-surface-variant">
                                {t("group.memberCount", {
                                    count: participants.length,
                                })}
                            </p>
                        </div>
                    </div>

                    {room.description && (
                        <p className="rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface">
                            {room.description}
                        </p>
                    )}

                    <div>
                        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                            {t("group.members", {
                                count: participants.length,
                            })}
                        </span>
                        <ul className="custom-scrollbar max-h-56 divide-y divide-outline-variant/60 overflow-hidden overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-low">
                            {participants.map((p) => (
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
                                            {p._id === currentUserId && (
                                                <span className="font-normal text-on-surface-variant">
                                                    {" "}
                                                    {t("group.you")}
                                                </span>
                                            )}
                                        </p>
                                        <p
                                            className={`text-[11px] ${
                                                roleOf(p) === "member"
                                                    ? "text-on-surface-variant"
                                                    : roleOf(p) === "creator"
                                                      ? "text-primary"
                                                      : "text-amber-600 dark:text-amber-400"
                                            }`}
                                        >
                                            {t(`group.${roleOf(p)}`)}
                                        </p>
                                    </div>
                                    {p._id !== currentUserId && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                navigate(`/profile/${p._id}`)
                                            }
                                            title={t("group.viewProfile")}
                                            aria-label={t("group.viewProfileOf", {
                                                name: p.name,
                                            })}
                                            className={`shrink-0 rounded-lg p-1.5 text-on-surface-variant transition hover:bg-surface-container hover:text-primary ${focusRingClasses}`}
                                        >
                                            <svg
                                                className="h-4 w-4"
                                                fill="none"
                                                stroke="currentColor"
                                                viewBox="0 0 24 24"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={1.8}
                                                />
                                            </svg>
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={() => setConfirmLeave(true)}
                            disabled={creatorBlocked}
                            title={
                                creatorBlocked
                                    ? t("group.leaveBlockedPromote")
                                    : t("group.leaveGroup")
                            }
                            className={`w-full rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 ${focusRingClasses}`}
                        >
                            {t("group.leaveGroup")}
                        </button>
                        {creatorBlocked && (
                            <p className="mt-1.5 px-1 text-[11px] text-amber-600 dark:text-amber-400">
                                {participants.length <= 1
                                    ? t("group.soleMemberHint")
                                    : t("group.creatorPromoteHint")}
                            </p>
                        )}
                    </div>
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
                            className={`rounded-xl px-4 py-2 text-xs font-medium text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface ${focusRingClasses}`}
                        >
                            {t("group.closeAction")}
                        </button>
                    </div>
                </footer>
            </Modal>
            <ConfirmDialog
                isOpen={confirmLeave}
                title={t("group.leaveConfirmTitle")}
                message={t("group.leaveConfirmMessage", {
                    name: room.name,
                })}
                confirmLabel={
                    leaving ? t("group.leaving") : t("group.leave")
                }
                danger
                onCancel={() => setConfirmLeave(false)}
                onConfirm={handleLeave}
            />
        </>
    );
}
