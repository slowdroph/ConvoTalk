import { createContext } from "react";

export interface FriendsContextType {
    incomingCount: number;
    version: number;
    refreshCounter: () => void;
}

export const FriendsContext = createContext<FriendsContextType | undefined>(
    undefined,
);