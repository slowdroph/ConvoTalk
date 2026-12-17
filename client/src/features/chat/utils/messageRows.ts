import type { Message } from "../../../types";

export const GROUP_WINDOW_MS = 5 * 60 * 1000;

export type GroupPosition = "single" | "first" | "middle" | "last";
export type DateLabelKind = "today" | "yesterday" | "date";

export interface DateRow {
    kind: "date";
    key: string;
    dayKey: string;
    date: Date;
    labelKind: DateLabelKind;
}

export interface MessageRow {
    kind: "message";
    key: string;
    message: Message;
    groupPosition: GroupPosition;
    showHeader: boolean;
    showTime: boolean;
    isLastInGroup: boolean;
}

export type MessageRowItem = DateRow | MessageRow;

function pad(value: number): string {
    return String(value).padStart(2, "0");
}

export function getLocalDayKey(value: Date | string): string {
    const date = value instanceof Date ? value : new Date(value);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function getDateLabelKind(
    value: Date | string,
    now: Date = new Date(),
): DateLabelKind {
    const date = value instanceof Date ? value : new Date(value);
    const todayKey = getLocalDayKey(now);
    const dateKey = getLocalDayKey(date);
    if (dateKey === todayKey) return "today";
    const yesterday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 1,
    );
    if (dateKey === getLocalDayKey(yesterday)) return "yesterday";
    return "date";
}

export function formatMessageDateLabel(
    value: Date | string,
    now: Date,
    labels: { locale: string; today: string; yesterday: string },
): string {
    const date = value instanceof Date ? value : new Date(value);
    const kind = getDateLabelKind(date, now);
    if (kind === "today") return labels.today;
    if (kind === "yesterday") return labels.yesterday;
    return new Intl.DateTimeFormat(labels.locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(date);
}

function senderId(message: Message): string | null {
    return message.sender?._id ?? null;
}

export function isGroupableMessage(message: Message): boolean {
    return (
        message.type !== "system" &&
        !message.deleted &&
        Boolean(message.sender) &&
        !message.parentMessage &&
        (!message.attachments || message.attachments.length === 0) &&
        message.status !== "pending" &&
        message.status !== "failed"
    );
}

function canJoinGroup(previous: Message, next: Message): boolean {
    if (!isGroupableMessage(previous) || !isGroupableMessage(next)) {
        return false;
    }
    if (senderId(previous) !== senderId(next)) return false;
    if (getLocalDayKey(previous.createdAt) !== getLocalDayKey(next.createdAt)) {
        return false;
    }
    const previousTime = new Date(previous.createdAt).getTime();
    const nextTime = new Date(next.createdAt).getTime();
    if (!Number.isFinite(previousTime) || !Number.isFinite(nextTime)) {
        return false;
    }
    const gap = nextTime - previousTime;
    return gap >= 0 && gap <= GROUP_WINDOW_MS;
}

function finalizeGroup(group: MessageRow[]): void {
    const length = group.length;
    group.forEach((row, index) => {
        const position: GroupPosition =
            length === 1
                ? "single"
                : index === 0
                  ? "first"
                  : index === length - 1
                    ? "last"
                    : "middle";
        row.groupPosition = position;
        row.showHeader = position === "first" || position === "single";
        row.showTime = position === "last" || position === "single";
        row.isLastInGroup = position === "last" || position === "single";
    });
}

export function buildMessageRows(
    messages: Message[],
    now: Date = new Date(),
): MessageRowItem[] {
    const rows: MessageRowItem[] = [];
    let lastDayKey: string | null = null;
    let currentGroup: MessageRow[] = [];

    const flushGroup = () => {
        if (currentGroup.length === 0) return;
        finalizeGroup(currentGroup);
        currentGroup = [];
    };

    for (const message of messages) {
        const dayKey = getLocalDayKey(message.createdAt);
        if (dayKey !== lastDayKey) {
            flushGroup();
            const date = new Date(message.createdAt);
            rows.push({
                kind: "date",
                key: `date:${dayKey}`,
                dayKey,
                date,
                labelKind: getDateLabelKind(date, now),
            });
            lastDayKey = dayKey;
        }

        const previousMessage =
            currentGroup.length > 0
                ? currentGroup[currentGroup.length - 1].message
                : null;
        const canJoin = Boolean(
            previousMessage && canJoinGroup(previousMessage, message),
        );
        if (!canJoin) flushGroup();

        const row: MessageRow = {
            kind: "message",
            key: message._id,
            message,
            groupPosition: "single",
            showHeader: true,
            showTime: true,
            isLastInGroup: true,
        };
        rows.push(row);
        if (isGroupableMessage(message)) {
            currentGroup.push(row);
        } else {
            finalizeGroup([row]);
        }
    }

    flushGroup();
    return rows;
}
