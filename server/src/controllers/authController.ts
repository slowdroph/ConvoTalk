import { Response, Request } from "express";
import * as authService from "../services/auth";
import {
    audit,
} from "../utils/audit";
import {
    handleError,
} from "../utils/errors";
import {
    refreshCookieOptions,
    REFRESH_COOKIE_NAME,
} from "../services/token";
import { getHttpClientIp } from "../utils/clientIp";

export async function register(req: Request, res: Response): Promise<void> {
    try {
        const {
            name,
            email,
            password,
            gender,
            birthdate,
            country,
            city,
            languages,
            languageLevels,
            language,
        } = req.body;
        const clientIp = getHttpClientIp(req);
        const userAgent = req.header("User-Agent") || "";
        const result = await authService.registerUser(
            {
                name,
                email,
                password,
                gender,
                birthdate,
                country,
                city,
                languages,
                languageLevels,
                language,
            },
            clientIp,
            userAgent,
        );

        if (result.alreadyExists) {
            res.status(201).json({
                message:
                    "If the email is valid, we send a confirmation link. Check your inbox.",
            });
            return;
        }

        audit({
            action: "auth.register",
            actorId: result.user._id,
            ip: getHttpClientIp(req),
            details: {
                emailDomain: email.split("@")[1] ?? null,
                acceptedTerms: true,
            },
        });

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions());

        res.status(201).json({
            message: result.emailSendingFailed
                ? "Account created, but the verification email could not be sent. Request a new email on the verification screen."
                : "Account created! We sent a confirmation link to your email.",
            ...(result.emailSendingFailed
                ? { emailSendingFailed: true }
                : {}),
            token: result.accessToken,
            user: result.user,
        });
    } catch (error) {
        handleError(error, res);
    }
}

export async function login(req: Request, res: Response): Promise<void> {
    try {
        const { email, password } = req.body;
        const userAgent = req.header("User-Agent") || "";
        const clientIp = getHttpClientIp(req);

        const result = await authService.loginUser(
            email,
            password,
            userAgent,
            clientIp,
        );

        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions());

        audit({
            action: "auth.login",
            actorId: result.user._id.toString(),
            ip: clientIp,
            details: { email, sessionId: result.sessionId, deviceType: result.deviceType },
        });

        res.json({
            token: result.accessToken,
            user: result.user,
        });
    } catch (error) {
        handleError(error, res);
    }
}

export async function refresh(req: Request, res: Response): Promise<void> {
    try {
        const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as
            | string
            | undefined;
        if (!refreshToken) {
            const { UnauthorizedError } = await import("../utils/errors");
            throw new UnauthorizedError("Session expired.");
        }

        const result = await authService.refreshSession(refreshToken, getHttpClientIp(req));
        res.cookie(
            REFRESH_COOKIE_NAME,
            result.refreshToken,
            refreshCookieOptions(),
        );
        res.json({
            token: result.accessToken,
            user: result.user,
        });
    } catch (error) {
        handleError(error, res);
    }
}

export async function logout(req: Request, res: Response): Promise<void> {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as
        | string
        | undefined;
    if (refreshToken) {
        await authService.logoutSession(refreshToken);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
    res.json({ message: "Session ended." });
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
    try {
        const rawToken = req.params.token;
        const token = Array.isArray(rawToken) ? rawToken[0] : rawToken;
        await authService.verifyEmailToken(token);
        res.json({
            message: "Email verified successfully! You can continue in the app.",
        });
    } catch (error) {
        handleError(error, res);
    }
}

export async function resendVerification(
    req: Request,
    res: Response,
): Promise<void> {
    try {
        const { email } = req.body;
        await authService.resendVerification(email);
        res.json({
            message:
                "If the email is valid and not yet confirmed, we send a new confirmation link.",
        });
    } catch (error) {
        handleError(error, res);
    }
}

export async function forgotPassword(
    req: Request,
    res: Response,
): Promise<void> {
    try {
        const { email } = req.body;
        await authService.requestPasswordReset(email);
        res.json({
            message:
                "If an account exists with this email, we send a password reset link.",
        });
    } catch (error) {
        handleError(error, res);
    }
}

export async function resetPassword(
    req: Request,
    res: Response,
): Promise<void> {
    try {
        const { token, password } = req.body;
        await authService.resetPassword(token, password);
        res.json({
            message: "Password reset successfully! Log in to continue.",
        });
    } catch (error) {
        handleError(error, res);
    }
}
