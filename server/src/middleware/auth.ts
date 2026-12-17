import { Request, Response, NextFunction } from "express";
import { AuthUser } from "../types";
import { verifyAccessToken } from "../services/token";
import { sendError } from "../utils/errors";

export interface AuthRequest extends Request {
    user?: AuthUser;
}

const auth = (req: AuthRequest, res: Response, next: NextFunction): void => {
    const token = req.header("Authorization")?.replace("Bearer ", "");

    if (!token) {
        sendError(
            res,
            401,
            "UNAUTHORIZED",
            "Access denied. No token provided.",
        );
        return;
    }

    try {
        const decoded = verifyAccessToken(token);
        req.user = { _id: decoded.userId, sessionId: decoded.sessionId };
        next();
    } catch {
        sendError(res, 401, "UNAUTHORIZED", "Invalid token.");
    }
};

export default auth;
