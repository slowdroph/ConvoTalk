import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import bcrypt from "bcryptjs";
import User from "../models/User";
import { generatePublicId } from "../utils/publicId";
import { type LanguageCode } from "../../../shared/i18n";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

vi.mock("../services/email", () => ({
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
    sendEmailChangeConfirmation: vi.fn().mockResolvedValue(undefined),
    sendAlreadyRegisteredEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../services/emailQueue", () => ({
    enqueueEmail: vi.fn(),
    startEmailQueue: vi.fn(),
    stopEmailQueue: vi.fn(),
}));

import { sendVerificationEmail } from "../services/email";
import { enqueueEmail } from "../services/emailQueue";
import {
    registerUser,
    requestPasswordReset,
    resendVerification,
} from "../services/auth";
import { updateProfile } from "../services/user";

const PASSWORD = "password123";
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0) Chrome/120.0";
let counter = 0;

async function createUser(options: {
    verified: boolean;
    language?: LanguageCode;
}) {
    counter += 1;
    const base = {
        name: `Idioma ${counter}`,
        email: `idioma-${counter}@test.com`,
        publicId: generatePublicId(),
        password: await bcrypt.hash(PASSWORD, 4),
        verified: options.verified,
    };

    return options.language
        ? User.create({ ...base, preferences: { language: options.language } })
        : User.create(base);
}

function registerInput(email: string, language?: LanguageCode) {
    return {
        name: "Novo Usuário",
        email,
        password: PASSWORD,
        gender: "other",
        birthdate: "1995-05-20",
        country: "BR",
        city: "São Paulo",
        languages: ["pt"],
        ...(language ? { language } : {}),
    };
}

beforeAll(async () => {
    await startTestDb();
});

afterAll(async () => {
    await stopTestDb();
});

beforeEach(async () => {
    await clearTestDb();
    vi.clearAllMocks();
    counter = 0;
});

describe("idioma dos emails por fluxo", () => {
    it("cadastro usa o idioma salvo na conta criada", async () => {
        const email = "cadastro-fr@test.com";

        await registerUser(
            registerInput(email, "fr"),
            "127.0.0.1",
            USER_AGENT,
        );

        expect(sendVerificationEmail).toHaveBeenCalledWith(
            email,
            "Novo Usuário",
            expect.any(String),
            "fr",
        );
    });

    it("cadastro sem idioma explícito usa o padrão da conta (inglês)", async () => {
        const email = "cadastro-default@test.com";

        await registerUser(registerInput(email), "127.0.0.1", USER_AGENT);

        expect(sendVerificationEmail).toHaveBeenCalledWith(
            email,
            "Novo Usuário",
            expect.any(String),
            "en",
        );
    });

    it("cadastro com email existente usa o idioma da conta existente", async () => {
        const existing = await createUser({
            verified: false,
            language: "es",
        });

        await registerUser(
            registerInput(existing.email, "fr"),
            "127.0.0.1",
            USER_AGENT,
        );

        expect(enqueueEmail).toHaveBeenCalledWith({
            kind: "alreadyRegistered",
            to: existing.email,
            language: "es",
        });
    });

    it("reenvio de verificação usa a preferência salva", async () => {
        const user = await createUser({
            verified: false,
            language: "es",
        });

        await resendVerification(user.email);

        expect(enqueueEmail).toHaveBeenCalledWith({
            kind: "verification",
            to: user.email,
            name: user.name,
            token: expect.any(String),
            language: "es",
        });
    });

    it("troca de email de usuário não verificado usa a preferência salva", async () => {
        const user = await createUser({
            verified: false,
            language: "fr",
        });
        const newEmail = "troca-nao-verificado@test.com";

        await updateProfile(user._id.toString(), {
            name: user.name,
            email: newEmail,
            currentPassword: PASSWORD,
        });

        expect(enqueueEmail).toHaveBeenCalledWith({
            kind: "verification",
            to: newEmail,
            name: user.name,
            token: expect.any(String),
            language: "fr",
        });
    });

    it("troca de email de usuário verificado usa a preferência salva", async () => {
        const user = await createUser({
            verified: true,
            language: "es",
        });
        const newEmail = "troca-verificado@test.com";

        await updateProfile(user._id.toString(), {
            name: user.name,
            email: newEmail,
            currentPassword: PASSWORD,
        });

        expect(enqueueEmail).toHaveBeenCalledWith({
            kind: "emailChange",
            to: newEmail,
            name: user.name,
            token: expect.any(String),
            language: "es",
        });
    });

    it("redefinição de senha usa a preferência salva", async () => {
        const user = await createUser({
            verified: true,
            language: "fr",
        });

        await requestPasswordReset(user.email);

        expect(enqueueEmail).toHaveBeenCalledWith({
            kind: "passwordReset",
            to: user.email,
            name: user.name,
            token: expect.any(String),
            language: "fr",
        });
    });

    it("conta legada sem preferência envia job sem idioma (fallback no email)", async () => {
        const user = await createUser({ verified: false });

        await resendVerification(user.email);

        const job = vi.mocked(enqueueEmail).mock.calls[0][0];
        expect(job.kind).toBe("verification");
        expect(job.language).toBeUndefined();
    });
});
