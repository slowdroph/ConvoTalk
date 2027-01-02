import { createContext } from "react";
import type { ActivityReadPayload } from "../types";
import type {
    ActivityCountSnapshot,
    ActivityCountStatus,
    ActivityProviderListener,
    ActivityReadInput,
} from "../features/activity/types";

export interface ActivityContextType {
    unreadCount: number | null;
    unreadCountComplete: boolean;
    countStatus: ActivityCountStatus;
    subscribe(listener: ActivityProviderListener): () => void;
    refreshCount(): void;
    markActivityRead(input: ActivityReadInput): Promise<ActivityReadPayload>;
    markAllActivityRead(): Promise<ActivityReadPayload>;
    captureListCountToken(): number;
    applyListCountSnapshot(
        token: number,
        snapshot: ActivityCountSnapshot,
    ): boolean;
}

export type ActivityContextValue = ActivityContextType;

export const ActivityContext = createContext<ActivityContextType | undefined>(
    undefined,
);
