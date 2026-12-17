import type { NextFunction, Response } from "express";
import User from "../models/User";
import type { AuthRequest } from "./auth";
import { sendError } from "../utils/errors";

export default async function requireVerified(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
): Promise<void> {
    const user = await User.findById(req.user!._id)
        .select("verified")
        .lean();

    if (!user) {
        sendError(res, 401, "UNAUTHORIZED", "Session expired.");
        return;
    }

    if (!user.verified) {
        sendError(
            res,
            403,
            "EMAIL_NOT_VERIFIED",
            "Please verify your email to continue.",
            { needsVerification: true },
        );
        return;
    }

    next();
}
