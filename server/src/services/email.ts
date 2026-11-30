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
    subtitle: string;
    paragraphs: string[];
    cta?: {
        url: string;
        label: string;
    };
    fallbackPrefix: string;
    securityNote: string;
    footerNote?: string;
}

const BRAND_STYLES = {
    pageBg: "#f4f5f7",
    container: "#ffffff",
    border: "#e6e8eb",
    heading: "#0f172a",
    text: "#475569",
    muted: "#64748b",
    subtle: "#94a3b8",
    accent: "#16a34a",
    accentSoft: "#ecfdf5",
    panelBg: "#f6f8f7",
    onAccent: "#ffffff",
};

const FONT_STACK =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function buildEmailHtml(params: EmailTemplateParams): string {
    const year = new Date().getFullYear();
    const cta = params.cta
        ? `
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
            <tr>
              <td align="center" bgcolor="${BRAND_STYLES.accent}" style="border-radius:10px;background-color:${BRAND_STYLES.accent};">
                <a href="${escapeHtml(params.cta.url)}" style="display:inline-block;padding:14px 36px;font-family:${FONT_STACK};font-size:15px;line-height:20px;font-weight:700;color:${BRAND_STYLES.onAccent};text-decoration:none;border-radius:10px;">${escapeHtml(params.cta.label)}</a>
              </td>
            </tr>
          </table>`
        : "";
    const fallback = params.cta
        ? `
          <p style="margin:24px 0 8px;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${BRAND_STYLES.muted};">${escapeHtml(params.fallbackPrefix)}</p>
          <p style="margin:0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;word-break:break-all;overflow-wrap:anywhere;">
            <a href="${escapeHtml(params.cta.url)}" style="color:${BRAND_STYLES.accent};text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">${escapeHtml(params.cta.url)}</a>
          </p>`
        : "";
    const footerNote = params.footerNote
        ? `<p style="margin:16px 0 8px;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:${BRAND_STYLES.subtle};text-align:center;">${escapeHtml(params.footerNote)}</p>`
        : "";
    const content = params.paragraphs
        .map(
            (paragraph) =>
                `<p style="margin:0 0 16px;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:${BRAND_STYLES.text};">${escapeHtml(paragraph)}</p>`,
        )
        .join("\n              ");

    return `
        <!DOCTYPE html>
        <html lang="${params.lang}">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="x-apple-disable-message-reformatting">
            <title>ConvoTalk</title>
            <style>
              body { margin: 0; padding: 0; }
              .preheader { display: none !important; max-height: 0; overflow: hidden; visibility: hidden; opacity: 0; }
              @media only screen and (max-width: 480px) {
                .container { width: 100% !important; }
                .px { padding-left: 20px !important; padding-right: 20px !important; }
                .h1 { font-size: 22px !important; }
              }
            </style>
          </head>
          <body style="margin:0;padding:0;background-color:${BRAND_STYLES.pageBg};">
            <span class="preheader">${escapeHtml(params.preheader)}</span>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${BRAND_STYLES.pageBg};">
              <tr>
                <td align="center" style="padding:32px 12px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="container" style="width:600px;max-width:600px;background-color:${BRAND_STYLES.container};border:1px solid ${BRAND_STYLES.border};border-radius:16px;overflow:hidden;">
                    <tr>
                      <td align="center" class="px" style="padding:32px 32px 8px;">
                        <p style="margin:0;font-family:${FONT_STACK};font-size:20px;line-height:26px;font-weight:700;letter-spacing:-0.2px;color:${BRAND_STYLES.heading};">Convo<span style="color:${BRAND_STYLES.accent};">Talk</span></p>
                      </td>
                    </tr>
                    <tr>
                      <td align="center" style="padding:16px 32px 8px;">
                        <svg width="72" height="72" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="presentation">
                          <rect x="8" y="16" width="56" height="40" rx="8" fill="${BRAND_STYLES.accentSoft}" stroke="${BRAND_STYLES.accent}" stroke-width="2"/>
                          <path d="M10 21L36 38L62 21" stroke="${BRAND_STYLES.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                          <circle cx="54" cy="52" r="14" fill="${BRAND_STYLES.accent}"/>
                          <path d="M47.5 52.2L51.8 56.5L60.5 47.5" stroke="${BRAND_STYLES.onAccent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                      </td>
                    </tr>
                    <tr>
                      <td class="px" style="padding:8px 32px 32px;">
                        <h1 class="h1" style="margin:0 0 8px;font-family:${FONT_STACK};font-size:24px;line-height:1.3;font-weight:700;color:${BRAND_STYLES.heading};">${escapeHtml(params.heading)}</h1>
                        <p style="margin:0 0 24px;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:${BRAND_STYLES.muted};">${escapeHtml(params.subtitle)}</p>
                        ${content}
                        ${cta}
                        ${fallback}
                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:24px 0 0;">
                          <tr>
                            <td bgcolor="${BRAND_STYLES.panelBg}" style="background-color:${BRAND_STYLES.panelBg};border:1px solid ${BRAND_STYLES.border};border-radius:10px;padding:12px 16px;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${BRAND_STYLES.muted};">${escapeHtml(params.securityNote)}</td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td class="px" style="padding:0 32px 32px;">
                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                          <tr>
                            <td style="height:1px;background-color:${BRAND_STYLES.border};font-size:0;line-height:0;">&nbsp;</td>
                          </tr>
                        </table>
                        ${footerNote}
                        <p style="margin:16px 0 0;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:${BRAND_STYLES.subtle};text-align:center;">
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
            subtitle: template.subtitle,
            paragraphs: template.paragraphs,
            fallbackPrefix: copy.fallbackPrefix,
            securityNote: template.securityNote,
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
            subtitle: template.subtitle,
            paragraphs: template.paragraphs,
            fallbackPrefix: copy.fallbackPrefix,
            securityNote: template.securityNote,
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
            subtitle: template.subtitle,
            paragraphs: template.paragraphs,
            fallbackPrefix: copy.fallbackPrefix,
            securityNote: template.securityNote,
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
            subtitle: template.subtitle,
            paragraphs: template.paragraphs,
            fallbackPrefix: copy.fallbackPrefix,
            securityNote: template.securityNote,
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
