import { logger } from "./logger";

const REQUIRED_VARS = [
    "MONGO_URI",
    "JWT_SECRET",
    "REFRESH_TOKEN_SECRET",
    "CLIENT_URL",
] as const;

const OPTIONAL_VARS = [
    "PORT",
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
    "RESEND_API_KEY",
    "VAPID_PUBLIC_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_SUBJECT",
    "TURN_URL",
    "TURN_USERNAME",
    "TURN_SECRET",
    "OPENROUTER_API_KEY",
    "AI_ENABLED",
    "AI_MODEL",
    "AI_FALLBACK_MODELS",
    "AI_TIMEOUT_MS",
    "AI_MAX_CONTEXT_MESSAGES",
    "AI_SUMMARY_MAX_TOKENS",
    "AI_SUGGESTIONS_MAX_TOKENS",
] as const;


const MIN_SECRET_LENGTH = 32;

function isValidHttpUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

function isValidPort(value: string): boolean {
    if (!value) {
        return true;
    }
    const port = Number(value);
    return Number.isInteger(port) && port >= 1 && port <= 65535;
}

export function validateEnv(): void {
    const missing = REQUIRED_VARS.filter((key) => !process.env[key]);

    if (missing.length > 0) {
        throw new Error(
            `Variáveis de ambiente obrigatórias ausentes: ${missing.join(
                ", ",
            )}. Verifique o arquivo .env.`,
        );
    }

    const clientUrl = process.env.CLIENT_URL!;
    if (!isValidHttpUrl(clientUrl)) {
        throw new Error(
            `CLIENT_URL invalid: "${clientUrl}". Must be a valid http(s) URL.`,
        );
    }

    if (!isValidPort(process.env.PORT || "")) {
        throw new Error(
            `PORT invalid: "${process.env.PORT}". Must be a number between 1 and 65535.`,
        );
    }

    const isProduction = process.env.NODE_ENV === "production";

    for (const key of ["JWT_SECRET", "REFRESH_TOKEN_SECRET"] as const) {
        const value = process.env[key]!;
        if (value.length < MIN_SECRET_LENGTH) {
            if (isProduction) {
                throw new Error(
                    `${key} must be at least ${MIN_SECRET_LENGTH} characters in production.`,
                );
            }
            logger.warn(
                { key, length: value.length },
                "Authentication secret is too short. Use at least 32 characters.",
            );
        }
    }

    if (process.env.JWT_SECRET === process.env.REFRESH_TOKEN_SECRET) {
        if (isProduction) {
            throw new Error(
                "JWT_SECRET and REFRESH_TOKEN_SECRET must be different in production.",
            );
        }
        logger.warn(
            {},
            "JWT_SECRET and REFRESH_TOKEN_SECRET are equal. Use distinct values.",
        );
    }

    const missingOptional = OPTIONAL_VARS.filter((key) => !process.env[key]);
    if (missingOptional.length > 0) {
        logger.warn(
            { missingOptional },
            "Optional environment variables are missing. Corresponding features will be unavailable.",
        );
    }

    if (!process.env.RESEND_API_KEY) {
        logger.warn(
            {},
            "RESEND_API_KEY is missing: transactional emails will be queued and fail to send. Configure it to enable email verification and password reset.",
        );
    }

    const aiEnabled = process.env.AI_ENABLED !== "false";
    if (aiEnabled && !process.env.OPENROUTER_API_KEY) {
        logger.warn(
            {},
            "OPENROUTER_API_KEY is missing: AI assistant features will be unavailable. Set AI_ENABLED=false to disable it explicitly.",
        );
    }
}

export function getAllowedOrigins(): string[] {
    const origins = new Set<string>();
    const clientUrl = process.env.CLIENT_URL;
    if (clientUrl) origins.add(clientUrl);

    const extra = process.env.CORS_ORIGINS;
    if (extra) {
        for (const origin of extra.split(",")) {
            const trimmed = origin.trim();
            if (trimmed && isValidHttpUrl(trimmed)) origins.add(trimmed);
        }
    }

    return [...origins];
}
