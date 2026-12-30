import { createContext } from "react";
import type { Room } from "../types";
import type { ConversationSections } from "../features/chat/conversation/types";

export interface RoomsContextType {
    rooms: Room[];
    roomsLoading: boolean;
    roomsError: string | null;
    activeRoom: string | null;
    unreadCounts: Record<string, number>;
    mentionUnreadCounts: Record<string, number>;
    totalUnread: number;
    sections: ConversationSections;
    archivedUnreadHint: boolean;
    loadRooms: () => Promise<Room[] | null>;
    setActiveRoom: (roomId: string | null) => void;
    markRoomRead: (roomId: string) => void;
    removeRoom: (roomId: string) => void;
    updateRoom: (room: Room) => void;
    isRoomMuted: (roomId: string) => boolean;
}

export const RoomsContext = createContext<RoomsContextType | undefined>(
    undefined,
);
