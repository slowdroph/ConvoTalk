import "dotenv/config";
import { Resend } from "resend";
import type { LanguageCode } from "../../../shared/i18n";
import { getEmailCopy } from "../i18n/email";

let resend: Resend | null = null;

function getResend(): Resend {
    if (!resend) {
        resend = new Resend(process.env.RESEND_API_KEY);
    }
    return resend;
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

const EMAIL_FROM =
    process.env.EMAIL_FROM || "ConvoTalk <noreply@convotalk.live>";

interface EmailTemplateParams {
    lang: LanguageCode;
    footerTagline: string;
    preheader: string;
    heading: string;
    paragraphs: string[];
    cta?: {
        url: string;
        label: string;
    };
    footerNote?: string;
}

const BRAND_STYLES = {
    bg: "#0c0c0d",
    container: "#18181b",
    border: "#27272a",
    heading: "#fafafa",
    text: "#a1a1aa",
    muted: "#52525b",
    accent: "#16a34a",
    accentDark: "#15803d",
    onAccent: "#ffffff",
};

function buildEmailHtml(params: EmailTemplateParams): string {
    const year = new Date().getFullYear();
    const cta = params.cta
        ? `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="btn-table">
          <tr>
            <td class="btn-wrap">
              <a href="${escapeHtml(params.cta.url)}" class="btn" style="color: #ffffff; text-decoration: none;">${escapeHtml(params.cta.label)}</a>
            </td>
          </tr>
        </table>`
        : "";
    const footerNote = params.footerNote
        ? `<p class="footer-note">${escapeHtml(params.footerNote)}</p>`
        : "";
    const content = params.paragraphs
        .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
        .join("\n          ");

    return `
        <!DOCTYPE html>
        <html lang="${params.lang}">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="color-scheme" content="dark dark">
            <meta name="supported-color-schemes" content="dark">
            <title>ConvoTalk</title>
            <style>
              body {
                margin: 0;
                padding: 0;
                background-color: ${BRAND_STYLES.bg};
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                -webkit-font-smoothing: antialiased;
              }
              .preheader {
                display: none;
                max-height: 0;
                overflow: hidden;
                visibility: hidden;
                opacity: 0;
                color: ${BRAND_STYLES.bg};
                font-size: 1px;
                line-height: 1px;
              }
              .email-body {
                background-color: ${BRAND_STYLES.bg};
                padding: 32px 16px;
              }
              .email-container {
                width: 100%;
                max-width: 480px;
                background-color: ${BRAND_STYLES.container};
                border: 1px solid ${BRAND_STYLES.border};
                border-radius: 20px;
                overflow: hidden;
              }
              .header {
                padding: 32px 32px 24px;
              }
              .brand {
                margin: 0;
                color: ${BRAND_STYLES.heading};
                font-size: 18px;
                font-weight: 700;
                text-align: center;
              }
              .divider {
                height: 1px;
                background-color: ${BRAND_STYLES.border};
                border: 0;
              }
              .divider-accent {
                height: 3px;
                background: linear-gradient(90deg, ${BRAND_STYLES.accent} 0%, rgba(22, 163, 74, 0) 100%);
                border: 0;
              }
              .content {
                padding: 28px 32px 32px;
              }
              h1 {
                margin: 0 0 16px;
                color: ${BRAND_STYLES.heading};
                font-size: 22px;
                line-height: 1.3;
                font-weight: 700;
              }
              p {
                margin: 0 0 16px;
                color: ${BRAND_STYLES.text};
                font-size: 15px;
                line-height: 1.6;
              }
              p:last-child {
                margin-bottom: 0;
              }
              .btn-table {
                margin: 24px auto 0;
              }
              .btn-wrap {
                border-radius: 12px;
                overflow: hidden;
              }
              .btn {
                display: block;
                padding: 14px 36px;
                background-color: ${BRAND_STYLES.accent};
                background-image: linear-gradient(180deg, ${BRAND_STYLES.accent} 0%, ${BRAND_STYLES.accentDark} 100%);
                color: ${BRAND_STYLES.onAccent} !important;
                font-size: 15px;
                font-weight: 700;
                text-decoration: none;
                text-align: center;
                border-radius: 12px;
              }
              .footer-note {
                margin-top: 24px;
                padding-top: 16px;
                border-top: 1px solid ${BRAND_STYLES.border};
                color: ${BRAND_STYLES.muted};
                font-size: 13px;
                text-align: center;
              }
              .footer {
                padding: 8px 32px 28px;
              }
              .footer-text {
                margin: 0;
                color: ${BRAND_STYLES.muted};
                font-size: 12px;
                line-height: 1.5;
                text-align: center;
              }
              @media (prefers-color-scheme: dark) {
                body { background-color: ${BRAND_STYLES.bg} !important; }
                .email-body { background-color: ${BRAND_STYLES.bg} !important; }
                .email-container { background-color: ${BRAND_STYLES.container} !important; }
              }
              @media (prefers-color-scheme: dark) {
                [data-ogsc] .email-body { background-color: ${BRAND_STYLES.bg} !important; }
                [data-ogsc] .email-container { background-color: ${BRAND_STYLES.container} !important; }
              }
              @media only screen and (max-width: 480px) {
                .email-body { padding: 16px 8px; }
                .header { padding: 24px 20px 16px; }
                .content { padding: 24px 20px; }
                .footer { padding: 8px 20px 20px; }
              }
            </style>
          </head>
          <body>
            <span class="preheader">${escapeHtml(params.preheader)}</span>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td align="center" class="email-body">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="email-container">
                    <tr>
                      <td class="header">
                        <p class="brand">ConvoTalk</p>
                      </td>
                    </tr>
                    <tr>
                      <td class="divider-accent"></td>
                    </tr>
                    <tr>
                      <td class="content">
                        <h1>${escapeHtml(params.heading)}</h1>
                        ${content}
                        ${cta}
                        ${footerNote}
                      </td>
                    </tr>
                    <tr>
                      <td class="footer">
                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                          <tr>
                            <td class="divider"></td>
                          </tr>
                        </table>
                        <p class="footer-text">
                          ConvoTalk &mdash; ${escapeHtml(params.footerTagline)}<br>
                          &copy; ${year} ConvoTalk
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </body>
        </html>
      `;
}

function clientUrl(): string {
    return process.env.CLIENT_URL || "http://localhost:5173";
}

function buildCtaUrl(path: string, token: string): string {
    return `${clientUrl()}${path}?token=${encodeURIComponent(token)}`;
}

export function buildVerificationEmail(
    name: string,
    token: string,
    language?: string | null,
): { subject: string; html: string } {
    const copy = getEmailCopy(language);
    const template = copy.verification;

    return {
        subject: template.subject,
        html: buildEmailHtml({
            lang: copy.htmlLang,
            footerTagline: copy.footerTagline,
            preheader: template.preheader,
            heading: template.heading(name),
            paragraphs: template.paragraphs,
            cta: {
                url: buildCtaUrl("/verify-email", token),
                label: template.ctaLabel,
            },
            footerNote: template.footerNote,
        }),
    };
}

export function buildEmailChangeEmail(
    name: string,
    token: string,
    language?: string | null,
): { subject: string; html: string } {
    const copy = getEmailCopy(language);
    const template = copy.emailChange;

    return {
        subject: template.subject,
        html: buildEmailHtml({
            lang: copy.htmlLang,
            footerTagline: copy.footerTagline,
            preheader: template.preheader,
            heading: template.heading(name),
            paragraphs: template.paragraphs,
            cta: {
                url: buildCtaUrl("/confirm-email-change", token),
                label: template.ctaLabel,
            },
            footerNote: template.footerNote,
        }),
    };
}

export function buildAlreadyRegisteredEmail(
    language?: string | null,
): { subject: string; html: string } {
    const copy = getEmailCopy(language);
    const template = copy.alreadyRegistered;

    return {
        subject: template.subject,
        html: buildEmailHtml({
            lang: copy.htmlLang,
            footerTagline: copy.footerTagline,
            preheader: template.preheader,
            heading: template.heading,
            paragraphs: template.paragraphs,
            cta: {
                url: `${clientUrl()}/login`,
                label: template.ctaLabel,
            },
            footerNote: template.footerNote,
        }),
    };
}

export function buildPasswordResetEmail(
    name: string,
    token: string,
    language?: string | null,
): { subject: string; html: string } {
    const copy = getEmailCopy(language);
    const template = copy.passwordReset;

    return {
        subject: template.subject,
        html: buildEmailHtml({
            lang: copy.htmlLang,
            footerTagline: copy.footerTagline,
            preheader: template.preheader,
            heading: template.heading(name),
            paragraphs: template.paragraphs,
            cta: {
                url: buildCtaUrl("/reset-password", token),
                label: template.ctaLabel,
            },
            footerNote: template.footerNote,
        }),
    };
}

export async function sendVerificationEmail(
    email: string,
    name: string,
    token: string,
    language?: string | null,
): Promise<void> {
    const { subject, html } = buildVerificationEmail(name, token, language);

    await getResend().emails.send({
        from: EMAIL_FROM,
        to: email,
        subject,
        html,
    });
}

export async function sendEmailChangeConfirmation(
    email: string,
    name: string,
    token: string,
    language?: string | null,
): Promise<void> {
    const { subject, html } = buildEmailChangeEmail(name, token, language);

    await getResend().emails.send({
        from: EMAIL_FROM,
        to: email,
        subject,
        html,
    });
}

export async function sendAlreadyRegisteredEmail(
    email: string,
    language?: string | null,
): Promise<void> {
    const { subject, html } = buildAlreadyRegisteredEmail(language);

    await getResend().emails.send({
        from: EMAIL_FROM,
        to: email,
        subject,
        html,
    });
}

export async function sendPasswordResetEmail(
    email: string,
    name: string,
    token: string,
    language?: string | null,
): Promise<void> {
    const { subject, html } = buildPasswordResetEmail(name, token, language);

    await getResend().emails.send({
        from: EMAIL_FROM,
        to: email,
        subject,
        html,
    });
}
