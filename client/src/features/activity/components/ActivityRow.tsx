import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/ui/Avatar";
import Icon from "../../../components/ui/Icon";
import { focusRingClasses } from "../../../components/ui/buttonStyles";
import {
    formatDate,
    formatRelativeTime,
} from "../../../i18n/formatters";
import type { ActivityItemPayload } from "../../../types";
import { activityItemHref } from "../activityFilter";

interface ActivityRowProps {
    item: ActivityItemPayload;
    onActivate: (item: ActivityItemPayload) => void;
}

const TYPE_ICON: Record<ActivityItemPayload["type"], string> = {
    mention: "notifications",
    reply: "message",
    friend_request: "person_add",
    group_added: "groups",
    missed_call: "call_end",
};

const TYPE_ICON_CLASS: Record<ActivityItemPayload["type"], string> = {
    mention: "bg-primary-soft text-primary",
    reply: "bg-primary-soft text-primary",
    friend_request: "bg-success-surface text-success",
    group_added: "bg-surface-container-high text-on-surface-variant",
    missed_call: "bg-error-surface text-error",
};

const SENTENCE_KEY: Record<
    Exclude<ActivityItemPayload["type"], "missed_call" | "friend_request">,
    string
> = {
    mention: "row.sentences.mention",
    reply: "row.sentences.reply",
    group_added: "row.sentences.groupAdded",
};

const ActivityRow = forwardRef<HTMLAnchorElement, ActivityRowProps>(
    function ActivityRow({ item, onActivate }, ref) {
        const { t } = useTranslation("activity");
        const isRead = item.readAt !== null;
        const actorName = item.actor?.name?.trim() || t("row.someone");
        const roomName = item.room?.name?.trim() || "";
        const roomLabel = roomName || t("row.context.conversation");

        let sentence: string;
        if (item.type === "friend_request") {
            sentence = t("row.sentences.friendRequest", {
                actor: actorName,
            });
        } else if (item.type === "missed_call") {
            const key =
                item.callType === "video"
                    ? "row.sentences.missedCallVideo"
                    : item.callType === "audio"
                      ? "row.sentences.missedCallAudio"
                      : "row.sentences.missedCall";
            sentence = t(key, { actor: actorName });
        } else {
            sentence = t(SENTENCE_KEY[item.type], {
                actor: actorName,
                room: roomLabel,
            });
        }

        const contextType =
            item.type === "friend_request"
                ? t("row.context.friends")
                : item.type === "missed_call"
                  ? item.callType === "video"
                      ? t("row.context.videoCall")
                      : item.callType === "audio"
                        ? t("row.context.audioCall")
                        : t("row.context.call")
                  : item.room
                    ? item.room.type === "group"
                        ? t("row.context.group")
                        : t("row.context.direct")
                    : t("row.context.conversation");

        const preview =
            typeof item.preview === "string" && item.preview.trim().length > 0
                ? item.preview
                : null;
        const relativeTime = formatRelativeTime(item.createdAt);
        const exactTime = formatDate(item.createdAt, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
        const iconName =
            item.type === "missed_call" && item.callType === "video"
                ? "videocam"
                : TYPE_ICON[item.type];

        return (
            <li>
                <Link
                    ref={ref}
                    to={activityItemHref(item)}
                    onClick={() => onActivate(item)}
                    data-activity-id={item.id}
                    data-read={isRead ? "true" : "false"}
                    className={`group flex min-h-11 w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors sm:p-4 ${focusRingClasses} ${
                        isRead
                            ? "border-outline-variant bg-surface-container-low hover:bg-surface-container"
                            : "border-primary-border bg-surface-container hover:bg-surface-container-high"
                    }`}
                >
                    <span aria-hidden="true" className="relative shrink-0">
                        <Avatar
                            src={item.actor?.avatar || undefined}
                            name={actorName}
                            size="md"
                        />
                        <span
                            aria-hidden="true"
                            className={`absolute -bottom-1 -right-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-surface-container ${TYPE_ICON_CLASS[item.type]}`}
                        >
                            <Icon name={iconName} className="text-xs" />
                        </span>
                    </span>

                    <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                            <span
                                className={`min-w-0 break-words text-sm text-on-surface ${
                                    isRead ? "font-normal" : "font-semibold"
                                }`}
                            >
                                {sentence}
                            </span>
                            {!isRead ? (
                                <span
                                    aria-hidden="true"
                                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                                />
                            ) : (
                                <Icon
                                    name="check"
                                    className="mt-0.5 shrink-0 text-base text-success"
                                />
                            )}
                        </span>

                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-on-surface-variant">
                            {roomName && (
                                <span className="min-w-0 truncate">
                                    {roomName}
                                </span>
                            )}
                            {roomName && <span aria-hidden="true">·</span>}
                            <span>{contextType}</span>
                            <span aria-hidden="true">·</span>
                            <time
                                dateTime={item.createdAt}
                                title={exactTime}
                                className="shrink-0"
                            >
                                <span>{relativeTime}</span>
                                <span className="sr-only">
                                    {" "}
                                    · {exactTime}
                                </span>
                            </time>
                        </span>

                        {preview && (
                            <span className="mt-2 block line-clamp-2 break-words text-sm text-on-surface-variant">
                                {preview}
                            </span>
                        )}

                        <span className="sr-only">
                            {isRead ? t("row.read") : t("row.unread")}
                        </span>
                    </span>
                </Link>
            </li>
        );
    },
);

export default ActivityRow;
