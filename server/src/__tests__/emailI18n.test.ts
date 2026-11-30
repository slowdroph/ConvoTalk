import { describe, expect, it } from "vitest";
import {
    SUPPORTED_LANGUAGES,
    type LanguageCode,
} from "../../../shared/i18n";
import { getEmailCopy } from "../i18n/email";
import {
    buildAlreadyRegisteredEmail,
    buildEmailChangeEmail,
    buildPasswordResetEmail,
    buildVerificationEmail,
} from "../services/email";

const TEMPLATE_KEYS = [
    "verification",
    "emailChange",
    "alreadyRegistered",
    "passwordReset",
] as const;

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

describe("getEmailCopy", () => {
    it("normaliza a preferência antes de resolver o idioma", () => {
        expect(getEmailCopy("pt").htmlLang).toBe("pt-BR");
        expect(getEmailCopy("pt_BR").htmlLang).toBe("pt-BR");
        expect(getEmailCopy("en-US").htmlLang).toBe("en");
    });

    it("usa inglês quando o idioma está ausente ou não é suportado", () => {
        for (const value of [undefined, null, "", "de", "ja-JP"]) {
            expect(getEmailCopy(value).htmlLang).toBe("en");
        }
    });

    it("mantém a completude estrutural de todos os idiomas suportados", () => {
        for (const code of SUPPORTED_LANGUAGES) {
            const copy = getEmailCopy(code);
            expect(copy.htmlLang).toBe(code);
            expect(copy.footerTagline.trim()).not.toBe("");
            expect(copy.fallbackPrefix.trim()).not.toBe("");

            for (const key of TEMPLATE_KEYS) {
                const template = copy[key];
                expect(template.subject.trim()).not.toBe("");
                expect(template.preheader.trim()).not.toBe("");
                expect(template.subtitle.trim()).not.toBe("");
                expect(template.securityNote.trim()).not.toBe("");
                expect(template.paragraphs.length).toBeGreaterThan(0);
                for (const paragraph of template.paragraphs) {
                    expect(paragraph.trim()).not.toBe("");
                }
                expect(template.ctaLabel.trim()).not.toBe("");
                expect(template.footerNote.trim()).not.toBe("");

                const heading =
                    typeof template.heading === "function"
                        ? template.heading("Ana")
                        : template.heading;
                expect(heading.trim()).not.toBe("");
            }
        }
    });
});

describe("templates de email localizados", () => {
    function assertRendered(
        result: { subject: string; html: string },
        code: LanguageCode,
        ctaPath: string,
    ) {
        const copy = getEmailCopy(code);
        expect(result.html).toContain(`lang="${code}"`);
        expect(result.html).toContain(escapeHtml(copy.footerTagline));
        expect(result.html).toContain(escapeHtml(copy.fallbackPrefix));
        expect(result.html).toContain(`${ctaPath}?token=token-de-teste`);
    }

    it("renderiza o email de verificação no idioma do destinatário", () => {
        for (const code of SUPPORTED_LANGUAGES) {
            const copy = getEmailCopy(code);
            const result = buildVerificationEmail(
                "Ana",
                "token-de-teste",
                code,
            );

            expect(result.subject).toBe(copy.verification.subject);
            assertRendered(result, code, "/verify-email");
            expect(result.html).toContain(
                escapeHtml(copy.verification.heading("Ana")),
            );
            expect(result.html).toContain(
                escapeHtml(copy.verification.subtitle),
            );
            expect(result.html).toContain(
                escapeHtml(copy.verification.securityNote),
            );
            expect(result.html).toContain(
                escapeHtml(copy.verification.ctaLabel),
            );
        }
    });

    it("renderiza o email de troca de email no idioma do destinatário", () => {
        for (const code of SUPPORTED_LANGUAGES) {
            const copy = getEmailCopy(code);
            const result = buildEmailChangeEmail(
                "Ana",
                "token-de-teste",
                code,
            );

            expect(result.subject).toBe(copy.emailChange.subject);
            assertRendered(result, code, "/confirm-email-change");
            expect(result.html).toContain(
                escapeHtml(copy.emailChange.heading("Ana")),
            );
        }
    });

    it("renderiza o email de conta existente no idioma do destinatário", () => {
        for (const code of SUPPORTED_LANGUAGES) {
            const copy = getEmailCopy(code);
            const result = buildAlreadyRegisteredEmail(code);

            expect(result.subject).toBe(copy.alreadyRegistered.subject);
            expect(result.html).toContain(`lang="${code}"`);
            expect(result.html).toContain("/login");
            expect(result.html).toContain(
                escapeHtml(copy.alreadyRegistered.ctaLabel),
            );
        }
    });

    it("renderiza o email de redefinição de senha no idioma do destinatário", () => {
        for (const code of SUPPORTED_LANGUAGES) {
            const copy = getEmailCopy(code);
            const result = buildPasswordResetEmail(
                "Ana",
                "token-de-teste",
                code,
            );

            expect(result.subject).toBe(copy.passwordReset.subject);
            assertRendered(result, code, "/reset-password");
            expect(result.html).toContain(
                escapeHtml(copy.passwordReset.heading("Ana")),
            );
        }
    });

    it("não deixa textos em português nos demais idiomas", () => {
        for (const code of SUPPORTED_LANGUAGES.filter(
            (language) => language !== "pt-BR",
        )) {
            const result = buildVerificationEmail(
                "Ana",
                "token-de-teste",
                code,
            );

            expect(result.html).not.toContain("Olá");
            expect(result.html).not.toContain("Confirmar email");
            expect(result.subject).not.toContain("Confirme seu email");
        }
    });

    it("usa inglês como fallback para idiomas não suportados", () => {
        const result = buildVerificationEmail(
            "Ana",
            "token-de-teste",
            "de",
        );

        expect(result.html).toContain('lang="en"');
        expect(result.subject).toBe(
            getEmailCopy("en").verification.subject,
        );
    });

    it("escapa valores dinâmicos injetados no HTML", () => {
        const maliciousName = '<script>alert("x")</script> & cia';
        const result = buildVerificationEmail(
            maliciousName,
            "token-de-teste",
            "pt-BR",
        );

        expect(result.html).not.toContain("<script>");
        expect(result.html).toContain("&lt;script&gt;");
        expect(result.html).toContain("&quot;x&quot;");
        expect(result.html).toContain("&amp; cia");
    });

    it("codifica o token como parâmetro de URL", () => {
        const result = buildVerificationEmail("Ana", "a&b=c d", "en");

        expect(result.html).toContain("token=a%26b%3Dc%20d");
        expect(result.html).not.toContain("token=a&b=c d");
    });

    it("inclui CTA, link de fallback clicável e nota de segurança", () => {
        const copy = getEmailCopy("en");
        const result = buildVerificationEmail(
            "Ana",
            "token-de-teste",
            "en",
        );

        expect(result.html).toMatch(
            /href="[^"]*\/verify-email\?token=token-de-teste"/,
        );
        expect(result.html).toContain(escapeHtml(copy.fallbackPrefix));
        expect(result.html).toContain(
            escapeHtml(copy.verification.securityNote),
        );
        expect(result.html).toContain("word-break:break-all");
    });
});
