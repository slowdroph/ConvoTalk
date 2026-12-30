export interface BoundedMessageDedupe {
    has: (roomId: string, messageId: string) => boolean;
    add: (roomId: string, messageId: string) => void;
    clearRoom: (roomId: string) => void;
    clearAll: () => void;
}

export function createBoundedMessageDedupe(
    maxIdsPerRoom = 200,
    maxRooms = 100,
): BoundedMessageDedupe {
    const rooms = new Map<string, Set<string>>();

    function touchRoom(roomId: string): Set<string> {
        const existing = rooms.get(roomId);
        if (existing) {
            rooms.delete(roomId);
            rooms.set(roomId, existing);
            return existing;
        }
        const created = new Set<string>();
        rooms.set(roomId, created);
        while (rooms.size > maxRooms) {
            const oldest = rooms.keys().next().value;
            if (oldest === undefined) break;
            rooms.delete(oldest);
        }
        return created;
    }

    return {
        has(roomId, messageId) {
            return rooms.get(roomId)?.has(messageId) ?? false;
        },
        add(roomId, messageId) {
            const set = touchRoom(roomId);
            set.add(messageId);
            while (set.size > maxIdsPerRoom) {
                const oldest = set.values().next().value;
                if (oldest === undefined) break;
                set.delete(oldest);
            }
        },
        clearRoom(roomId) {
            rooms.delete(roomId);
        },
        clearAll() {
            rooms.clear();
        },
    };
}
