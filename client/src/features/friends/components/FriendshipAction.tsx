import { useTranslation } from "react-i18next";
import {
    focusRingClasses,
    primaryActionClasses,
} from "../../../components/ui/buttonStyles";
import type { FriendshipState } from "../../../types";
import {
    acceptFriendRequest,
    cancelFriendRequest,
    rejectFriendRequest,
    removeFriend,
    sendFriendRequest,
} from "../../../services/friends";
import { useFriendActions } from "../hooks/useFriendActions";

const FOCUS_RING = focusRingClasses;

const BASE =
    "relative z-10 inline-flex min-h-11 items-center justify-center rounded-xl border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BASE} border-primary-border bg-primary-soft text-primary hover:bg-primary-soft     ${FOCUS_RING}`;
const SOLID = `${BASE} ${primaryActionClasses}`;
const SECONDARY = `${BASE} border-outline-variant text-on-surface hover:bg-surface-container-low    ${FOCUS_RING}`;

interface FriendshipActionProps {
    state: FriendshipState;
    userId: string;
    onChange: (next: FriendshipState) => void;
    fullWidth?: boolean;
    tone?: "soft" | "solid" | "outline";
}

export default function FriendshipAction({
    state,
    userId,
    onChange,
    fullWidth = false,
    tone = "soft",
}: FriendshipActionProps) {
    const { t } = useTranslation("friends");
    const { busyId, run } = useFriendActions();
    const busy = busyId === userId;
    const primary =
        tone === "solid" ? SOLID : tone === "outline" ? SECONDARY : PRIMARY;
    const primaryClass = `${primary}${fullWidth ? " w-full" : ""}`;
    const actionWidth = fullWidth ? " flex-1" : "";
    const wrapperClass = `relative z-10 flex items-center gap-2${
        fullWidth ? " w-full" : ""
    }`;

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
                className={primaryClass}
            >
                {t("action.add")}
            </button>
        );
    }

    if (state.status === "pending" && state.direction === "outgoing") {
        return (
            <div className={wrapperClass}>
                <span
                    aria-hidden="true"
                    className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-outline-variant px-3 text-xs font-medium text-on-surface-variant  `}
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
                    className={`${SECONDARY}${actionWidth}`}
                >
                    {t("action.cancel")}
                </button>
            </div>
        );
    }

    if (state.status === "pending" && state.direction === "incoming") {
        return (
            <div className={wrapperClass}>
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
                    className={`${SECONDARY}${actionWidth}`}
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
                    className={`${primary}${actionWidth}`}
                >
                    {t("action.accept")}
                </button>
            </div>
        );
    }

    return (
        <div className={wrapperClass}>
            <span
                aria-hidden="true"
                className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-primary-border bg-primary-soft px-3 text-xs font-medium text-primary   `}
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
                className={`${SECONDARY}${actionWidth}`}
            >
                {t("action.remove")}
            </button>
        </div>
    );
}