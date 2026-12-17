import rateLimit from "express-rate-limit";
import type { Request } from "express";
import { getHttpClientIp } from "../utils/clientIp";
import type { AuthRequest } from "./auth";

function skipHealth(req: { path: string }): boolean {
    return req.path === "/api/health" || req.path === "/api/health/live";
}

function keyGenerator(req: Request): string {
    return getHttpClientIp(req);
}

export const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipHealth,
    keyGenerator,
    message: { message: "Too many requests. Please try again later." },
});

export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === "/refresh",
    keyGenerator,
    message: { message: "Too many attempts. Please wait 15 minutes." },
});

export const refreshLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: { message: "Too many session refreshes. Please wait a moment." },
});

export const searchLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: { message: "Too many searches. Please wait a minute." },
});

export function searchUserKeyGenerator(req: Request): string {
    const userId = (req as AuthRequest).user?._id;
    if (userId) return `user:${userId}`;
    return getHttpClientIp(req);
}

export const searchUserLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: searchUserKeyGenerator,
    message: { message: "Too many searches. Please wait a minute." },
});

export const resetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: {
        message: "Too many reset attempts. Please wait 15 minutes.",
    },
});

export const emailChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: {
        message:
            "Too many email change requests. Please wait 15 minutes.",
    },
});

// Aplicado em PUT /user/profile: só conta quando o body envia currentPassword,
// que é o único caso em que a troca de email (ou brute-force da senha) ocorre.
// Sem senha, o service falha com 401 antes de qualquer efeito.
export const profileEmailGuardLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    skip: (req) => !req.body?.currentPassword,
    message: {
        message:
            "Too many email change requests. Please wait 15 minutes.",
    },
});

export const profileUpdateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: {
        message: "Too many profile updates. Please wait 15 minutes.",
    },
});

export const previewLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: { message: "Too many link previews. Please wait a minute." },
});

export const pushLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    message: { message: "Too many push requests. Please wait a minute." },
});

export const aiLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: searchUserKeyGenerator,
    message: {
        message: "Too many assistant requests. Please wait a moment.",
    },
});

export const postWriteLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: searchUserKeyGenerator,
    message: {
        message: "You are posting too quickly. Please wait a few minutes.",
    },
});

export const postReadLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: searchUserKeyGenerator,
    message: { message: "Too many feed requests. Please wait a minute." },
});

export const postSearchLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: searchUserKeyGenerator,
    message: { message: "Too many feed searches. Please wait a minute." },
});

export const postInteractionLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: searchUserKeyGenerator,
    message: { message: "Too many interactions. Please wait a minute." },
});
