import type { Response } from "express";
import type { AuthRequest } from "../middleware/auth";
import { handleError } from "../utils/errors";
import { getSocketIO } from "../config/io";
import * as activityService from "../services/activity";

export async function listActivity(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const { limit, filter, cursor } = req.query as unknown as {
            limit: number;
            filter: "all" | "unread";
            cursor?: string;
        };
        const result = await activityService.listActivity(req.user!._id, {
            limit,
            filter,
            cursor,
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Failed to load activity.");
    }
}

export async function getActivityUnreadCount(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const result = await activityService.getUnreadCount(req.user!._id);
        res.json(result);
    } catch (error) {
        handleError(error, res, "Failed to load unread activity count.");
    }
}

export async function markActivityRead(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const body = req.body as { ids: string[] } | { all: true };
        const userId = req.user!._id;
        const result = await activityService.markActivityReadForUser(
            userId,
            body,
        );
        await activityService.emitActivityRead(getSocketIO(), userId, result);
        res.json(result);
    } catch (error) {
        handleError(error, res, "Failed to mark activity as read.");
    }
}
