import bcrypt from "bcryptjs";
import type { HydratedDocument } from "mongoose";
import User from "../models/User";
import Session from "../models/Session";
import type { IUser } from "../types";
import {
    UnauthorizedError,
    ValidationError,
} from "../utils/errors";
import {
    sendVerificationEmail,
} from "./email";
import { enqueueEmail } from "./emailQueue";
import {
    signAccessToken,
    signRefreshToken,
    verifyRefreshToken,
    hashRefreshToken,
    hashSecretToken,
    generateSecretToken,
    VERIFICATION_TOKEN_EXPIRES_MIN,
    RESET_TOKEN_EXPIRES_MIN,
} from "./token";
import { SALT_ROUNDS } from "../constants";
import { logger } from "../config/logger";
import { getSocketIO } from "../config/io";
import { emitForceLogout } from "../utils/socket";
import { notifyUserVerified } from "../socket/userEvents";
import { quotaSnapshot } from "./messageQuota";
import { generatePublicId } from "../utils/publicId";
import { normalizeLanguageLevels } from "../../../shared/profile";
import { DEFAULT_LANGUAGE, type LanguageCode } from "../../../shared/i18n";

function publicUser(user: {
    _id: unknown;
    name: string;
    email: string;
    publicId: string;
    avatar: string;
    verified?: boolean;
    messageQuotaDate?: string | null;
    messageQuotaUsed?: number | null;
    country?: string;
    city?: string;
    preferences?: { language?: string };
}): {
    _id: string;
    name: string;
    email: string;
    publicId: string;
    avatar: string;
    verified: boolean;
    messageQuota: ReturnType<typeof quotaSnapshot> | null;
    country: string;
    city: string;
    preferences?: { language?: string };
} {
    return {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        publicId: user.publicId,
        avatar: user.avatar,
        verified: Boolean(user.verified),
        messageQuota: user.verified ? null : quotaSnapshot(user),
        country: user.country || "",
        city: user.city || "",
        preferences: user.preferences?.language
            ? { language: user.preferences.language }
            : undefined,
    };
}

function parseDeviceType(userAgent: string): "web" | "mobile" | "desktop" | "unknown" {
    if (!userAgent) return "unknown";
    const ua = userAgent.toLowerCase();
    if (/mobile|android|iphone|ipad/.test(ua)) return "mobile";
    if (/electron/.test(ua)) return "desktop";
    return "web";
}

function buildDeviceLabel(userAgent: string): string {
    if (!userAgent) return "Dispositivo desconhecido";
    const ua = userAgent;
    let browser = "Navegador desconhecido";
    let os = "Sistema desconhecido";

    if (/chrome/i.test(ua) && !/edge|opr/i.test(ua)) browser = "Chrome";
    else if (/firefox/i.test(ua)) browser = "Firefox";
    else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = "Safari";
    else if (/edge/i.test(ua)) browser = "Edge";
    else if (/opr|opera/i.test(ua)) browser = "Opera";

    if (/windows/i.test(ua)) os = "Windows";
    else if (/macintosh|mac os/i.test(ua)) os = "Mac";
    else if (/linux/i.test(ua)) os = "Linux";
    else if (/android/i.test(ua)) os = "Android";
    else if (/iphone|ipad/i.test(ua)) os = "iOS";

    return `${browser} em ${os}`;
}

const MAX_SESSIONS_PER_USER = 10;
const REFRESH_REUSE_GRACE_MS = 60 * 1000;

async function createUserSession(
    user: HydratedDocument<IUser>,
    userAgent: string,
    ip?: string,
) {
    const deviceType = parseDeviceType(userAgent);
    const deviceLabel = buildDeviceLabel(userAgent);

    const tempRefreshToken = signRefreshToken(user._id.toString(), "pending");
    const session = await Session.create({
        userId: user._id,
        token: hashRefreshToken(tempRefreshToken),
        deviceType,
        userAgent: userAgent.slice(0, 500),
        ip: ip ?? null,
        deviceLabel,
        lastActiveAt: new Date(),
    });

    const accessToken = signAccessToken(user._id.toString(), session._id.toString());
    const finalRefreshToken = signRefreshToken(user._id.toString(), session._id.toString());
    session.token = hashRefreshToken(finalRefreshToken);
    await session.save();

    const excessCount = await Session.countDocuments({ userId: user._id }) - MAX_SESSIONS_PER_USER;
    if (excessCount > 0) {
        const oldestSessions = await Session.find({ userId: user._id })
            .sort({ createdAt: 1 })
            .limit(excessCount)
            .select("_id")
            .lean();
        if (oldestSessions.length > 0) {
            const idsToRemove = oldestSessions.map((s) => s._id);
            await Session.deleteMany({ _id: { $in: idsToRemove } });
        }
    }

    user.lastIp = ip ?? null;
    user.lastIpAt = new Date();
    await user.save();

    return {
        accessToken,
        refreshToken: finalRefreshToken,
        user: publicUser(user),
        sessionId: session._id.toString(),
        deviceType,
    };
}

export async function registerUser(
    input: {
        name: string;
        email: string;
        password: string;
        gender: string;
        birthdate: string;
        country: string;
        city: string;
        languages: string[];
        languageLevels?: Record<string, string>;
        language?: LanguageCode;
    },
    ip?: string,
    userAgent = "",
) {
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
    } = input;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
        enqueueEmail({
            kind: "alreadyRegistered",
            to: email,
            language: existingUser.preferences?.language,
        });
        return { alreadyExists: true as const, emailSendingFailed: false };
    }

    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    const hashedPassword = await bcrypt.hash(password, salt);

    const verificationToken = generateSecretToken();

    let publicId = generatePublicId();
    let user;
    const MAX_RETRIES = 3;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
            user = await User.create({
                name,
                email,
                publicId,
                password: hashedPassword,
                gender,
                birthdate: new Date(birthdate),
                country: country.toUpperCase(),
                city,
                languages,
                languageLevels: normalizeLanguageLevels(
                    languages,
                    languageLevels,
                ),
                preferences: { language: language ?? DEFAULT_LANGUAGE },
                verificationToken: hashSecretToken(verificationToken),
                verificationTokenExpiry: new Date(
                    Date.now() + VERIFICATION_TOKEN_EXPIRES_MIN * 60 * 1000,
                ),
                lastIp: ip ?? null,
                lastIpAt: new Date(),
            });
            break;
        } catch (err: unknown) {
            if (
                attempt < MAX_RETRIES - 1 &&
                err instanceof Error &&
                "code" in err &&
                (err as { code: number }).code === 11000
            ) {
                publicId = generatePublicId();
                continue;
            }
            throw err;
        }
    }
    if (!user) {
        throw new Error("Não foi possível criar o usuário. Tente novamente.");
    }

    let emailSendingFailed = false;
    try {
        await sendVerificationEmail(
            email,
            name,
            verificationToken,
            user.preferences?.language,
        );
    } catch (error) {
        logger.error(
            { error },
            "erro ao enviar email de verificação no cadastro",
        );
        emailSendingFailed = true;
    }

    return {
        alreadyExists: false as const,
        emailSendingFailed,
        ...(await createUserSession(user, userAgent, ip)),
    };
}

export async function loginUser(
    email: string,
    password: string,
    userAgent: string,
    ip?: string,
) {
    const user = await User.findOne({ email });
    if (!user) {
        throw new UnauthorizedError("Credenciais inválidas.");
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        throw new UnauthorizedError("Credenciais inválidas.");
    }

    return createUserSession(user, userAgent, ip);
}

export async function refreshSession(refreshToken: string, ip?: string) {
    const { userId, sessionId } = verifyRefreshToken(refreshToken);
    const user = await User.findById(userId);
    if (!user) {
        throw new UnauthorizedError("Sessão expirada.");
    }

    if (!sessionId) {
        throw new UnauthorizedError("Sessão legada. Faça login novamente.");
    }

    const session = await Session.findById(sessionId);
    if (!session) {
        throw new UnauthorizedError("Sessão expirada.");
    }

    const presentedHash = hashRefreshToken(refreshToken);

    if (session.token === presentedHash) {
        const newRefreshToken = signRefreshToken(userId, sessionId);
        session.previousToken = session.token;
        session.previousExpiresAt = new Date(Date.now() + REFRESH_REUSE_GRACE_MS);
        session.token = hashRefreshToken(newRefreshToken);
        session.lastActiveAt = new Date();
        if (ip && ip !== "unknown" && session.ip !== ip) {
            session.ip = ip;
        }
        await session.save();

        const accessToken = signAccessToken(userId, sessionId);

        return {
            accessToken,
            refreshToken: newRefreshToken,
            user: publicUser(user),
        };
    }

    if (
        session.previousToken === presentedHash &&
        session.previousExpiresAt &&
        session.previousExpiresAt.getTime() > Date.now()
    ) {
        logger.warn({ userId, sessionId }, "refresh token reutilizado dentro da janela de tolerância");
        session.lastActiveAt = new Date();
        await session.save();

        const accessToken = signAccessToken(userId, sessionId);

        return {
            accessToken,
            refreshToken,
            user: publicUser(user),
        };
    }

    throw new UnauthorizedError("Sessão expirada.");
}

export async function logoutSession(refreshToken: string) {
    try {
        const { sessionId } = verifyRefreshToken(refreshToken);
        if (sessionId) {
            await Session.findByIdAndDelete(sessionId);
        }
    } catch {
        // Token inválido — silently ignore
    }
}

export async function verifyEmailToken(token: string) {
    const user = await User.findOne({
        verificationToken: hashSecretToken(token),
        verificationTokenExpiry: { $gt: new Date() },
    });
    if (!user) {
        throw new ValidationError("Token inválido ou expirado.");
    }

    user.verified = true;
    user.verificationToken = null;
    user.verificationTokenExpiry = null;
    await user.save();

    await notifyUserVerified(user._id.toString());
}

export async function resendVerification(email: string) {
    const user = await User.findOne({ email });
    if (!user || user.verified) {
        return;
    }

    const verificationToken = generateSecretToken();
    user.verificationToken = hashSecretToken(verificationToken);
    user.verificationTokenExpiry = new Date(
        Date.now() + VERIFICATION_TOKEN_EXPIRES_MIN * 60 * 1000,
    );
    await user.save();

    enqueueEmail({
        kind: "verification",
        to: user.email,
        name: user.name,
        token: verificationToken,
        language: user.preferences?.language,
    });
}

export async function requestPasswordReset(email: string) {
    const user = await User.findOne({ email });
    if (user) {
        const resetToken = generateSecretToken();
        user.resetToken = hashSecretToken(resetToken);
        user.resetTokenExpiry = new Date(
            Date.now() + RESET_TOKEN_EXPIRES_MIN * 60 * 1000,
        );
        await user.save();

        enqueueEmail({
            kind: "passwordReset",
            to: user.email,
            name: user.name,
            token: resetToken,
            language: user.preferences?.language,
        });
    }
}

export async function resetPassword(token: string, newPassword: string) {
    const user = await User.findOne({
        resetToken: hashSecretToken(token),
        resetTokenExpiry: { $gt: new Date() },
    });
    if (!user) {
        throw new ValidationError("Token inválido ou expirado.");
    }

    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetToken = null;
    user.resetTokenExpiry = null;
    await user.save();

    await Session.deleteMany({ userId: user._id });

    const io = getSocketIO();
    if (io) {
        await emitForceLogout(io, user._id.toString(), "password_changed");
    }
}
