import { Socket } from "socket.io";
import { verifyAccessToken } from "../services/token";

declare module "socket.io" {
    interface Socket {
        userId?: string;
        sessionId?: string;
    }
}

export function socketAuth(socket: Socket, next: (err?: Error) => void): void {
    const token = socket.handshake.auth?.token;
    if (!token) {
        return next(new Error("Authentication required"));
    }

    try {
        const decoded = verifyAccessToken(token);
        socket.userId = decoded.userId;
        socket.sessionId = decoded.sessionId;
        next();
    } catch {
        next(new Error("Invalid token"));
    }
}
