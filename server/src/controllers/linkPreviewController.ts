import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { getLinkPreview } from "../services/linkPreview";
import { isPrivateHostname } from "../utils/ssrf";
import { logger } from "../config/logger";
import { sendError } from "../utils/errors";

export async function previewLink(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    const { url } = req.body as { url: string };

    try {
        let hostname: string;
        try {
            hostname = new URL(url).hostname;
        } catch {
            sendError(res, 400, "INVALID_URL", "Invalid URL.");
            return;
        }

        if (await isPrivateHostname(hostname)) {
            sendError(
                res,
                400,
                "BLOCKED_HOST",
                "The provided domain is not allowed.",
            );
            return;
        }

        const preview = await getLinkPreview(url);
        res.json(preview);
    } catch (error) {
        logger.warn(
            { url, err: (error as Error).message },
            "failed to generate link preview",
        );
        sendError(
            res,
            422,
            "PREVIEW_UNAVAILABLE",
            "Could not fetch a preview for this link.",
        );
    }
}
