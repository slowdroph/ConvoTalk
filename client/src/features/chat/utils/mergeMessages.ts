import type { Message } from "../../../types";

export function mergeFetchedMessages(
    fetched: Message[],
    local: Message[],
): Message[] {
    const fetchedById = new Map(fetched.map((message) => [message._id, message]));
    const fetchedClientIds = new Set(
        fetched
            .map((message) => message.clientMessageId)
            .filter((id): id is string => Boolean(id)),
    );

    const merged: Message[] = [];
    const seenIds = new Set<string>();

    for (const localMessage of local) {
        const fetchedMessage = fetchedById.get(localMessage._id);
        if (fetchedMessage) {
            if (!seenIds.has(fetchedMessage._id)) {
                merged.push(fetchedMessage);
                seenIds.add(fetchedMessage._id);
            }
            continue;
        }

        if (
            localMessage.clientMessageId &&
            fetchedClientIds.has(localMessage.clientMessageId)
        ) {
            continue;
        }

        if (!seenIds.has(localMessage._id)) {
            merged.push(localMessage);
            seenIds.add(localMessage._id);
        }
    }

    for (const fetchedMessage of fetched) {
        if (seenIds.has(fetchedMessage._id)) continue;
        merged.push(fetchedMessage);
        seenIds.add(fetchedMessage._id);
    }

    if (merged.some((message) => !Number.isFinite(Date.parse(message.createdAt)))) {
        return merged;
    }

    return merged.sort((left, right) => {
        return Date.parse(left.createdAt) - Date.parse(right.createdAt);
    });
}
