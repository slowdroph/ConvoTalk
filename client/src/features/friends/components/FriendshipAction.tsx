import { useTranslation } from "react-i18next";
import type { FriendshipState } from "../../../types";
import {
    acceptFriendRequest,
    cancelFriendRequest,
    rejectFriendRequest,
    removeFriend,
    sendFriendRequest,
} from "../../../services/friends";
import { useFriendActions } from "../hooks/useFriendActions";

const FOCUS_RING =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-noir-surface";

const BASE =
    "relative z-10 inline-flex min-h-10 items-center justify-center rounded-xl border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BASE} border-emerald-700/30 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/60 ${FOCUS_RING}`;
const SECONDARY = `${BASE} border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-noir-border dark:text-noir-text-bright dark:hover:bg-noir-surface-alt ${FOCUS_RING}`;

interface FriendshipActionProps {
    state: FriendshipState;
    userId: string;
    onChange: (next: FriendshipState) => void;
}

export default function FriendshipAction({
    state,
    userId,
    onChange,
}: FriendshipActionProps) {
    const { t } = useTranslation("friends");
    const { busyId, run } = useFriendActions();
    const busy = busyId === userId;

    if (state.status === "none") {
        return (
            <button
                type="button"
                disabled={busy}
                onClick={() =>
                    void run(
                        userId,
                        async () => {
                            const result = await sendFriendRequest(userId);
                            onChange(result.friendship);
                        },
                        "toasts.requestSent",
                    )
                }
                className={PRIMARY}
            >
                {t("action.add")}
            </button>
        );
    }

    if (state.status === "pending" && state.direction === "outgoing") {
        return (
            <div className="relative z-10 flex items-center gap-2">
                <span
                    aria-hidden="true"
                    className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-500 dark:border-noir-border dark:text-noir-text-muted"
                >
                    {t("action.pending")}
                </span>
                <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                        void run(
                            userId,
                            async () => {
                                await cancelFriendRequest(state.requestId);
                                onChange({ status: "none" });
                            },
                            "toasts.cancelled",
                        )
                    }
                    className={SECONDARY}
                >
                    {t("action.cancel")}
                </button>
            </div>
        );
    }

    if (state.status === "pending" && state.direction === "incoming") {
        return (
            <div className="relative z-10 flex items-center gap-2">
                <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                        void run(
                            userId,
                            async () => {
                                await rejectFriendRequest(state.requestId);
                                onChange({ status: "none" });
                            },
                            "toasts.rejected",
                        )
                    }
                    className={SECONDARY}
                >
                    {t("request.reject")}
                </button>
                <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                        void run(
                            userId,
                            async () => {
                                const result = await acceptFriendRequest(
                                    state.requestId,
                                );
                                onChange(result.friendship);
                            },
                            "toasts.accepted",
                        )
                    }
                    className={PRIMARY}
                >
                    {t("action.accept")}
                </button>
            </div>
        );
    }

    return (
        <div className="relative z-10 flex items-center gap-2">
            <span
                aria-hidden="true"
                className="inline-flex min-h-10 items-center rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-400"
            >
                {t("action.friends")}
            </span>
            <button
                type="button"
                disabled={busy}
                onClick={() =>
                    void run(
                        userId,
                        async () => {
                            await removeFriend(userId);
                            onChange({ status: "none" });
                        },
                        "toasts.removed",
                    )
                }
                className={SECONDARY}
            >
                {t("action.remove")}
            </button>
        </div>
    );
}