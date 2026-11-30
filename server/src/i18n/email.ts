import {
    DEFAULT_LANGUAGE,
    normalizeLanguage,
    type LanguageCode,
} from "../../../shared/i18n";

interface GreetingTemplate {
    subject: string;
    preheader: string;
    heading: (name: string) => string;
    subtitle: string;
    paragraphs: string[];
    ctaLabel: string;
    securityNote: string;
    footerNote: string;
}

interface StaticTemplate {
    subject: string;
    preheader: string;
    heading: string;
    subtitle: string;
    paragraphs: string[];
    ctaLabel: string;
    securityNote: string;
    footerNote: string;
}

export interface EmailCopy {
    htmlLang: LanguageCode;
    footerTagline: string;
    fallbackPrefix: string;
    verification: GreetingTemplate;
    emailChange: GreetingTemplate;
    alreadyRegistered: StaticTemplate;
    passwordReset: GreetingTemplate;
}

const EMAIL_COPY: Record<LanguageCode, EmailCopy> = {
    en: {
        htmlLang: "en",
        footerTagline: "Chat in real time",
        fallbackPrefix:
            "If the button doesn't work, copy and paste this link into your browser:",
        verification: {
            subject: "Confirm your email - ConvoTalk",
            preheader: "Confirm your email to start using ConvoTalk",
            heading: (name) => `Hi, ${name}!`,
            subtitle: "One quick step to start chatting on ConvoTalk.",
            paragraphs: [
                "Thanks for creating your ConvoTalk account. We're glad to have you here.",
                "To get started, confirm your email by clicking the button below.",
            ],
            ctaLabel: "Confirm email",
            securityNote:
                "This link is personal to your account. Don't share it with anyone.",
            footerNote: "If you didn't create an account, you can ignore this email.",
        },
        emailChange: {
            subject: "Confirm your new email - ConvoTalk",
            preheader: "Confirm your new email on ConvoTalk",
            heading: (name) => `Hi, ${name}!`,
            subtitle: "Confirm the new address for your ConvoTalk account.",
            paragraphs: [
                "We received a request to change the email on your ConvoTalk account.",
                "To confirm the new email, click the button below.",
                "This link is valid for 24 hours. If you didn't request this change, ignore this email.",
            ],
            ctaLabel: "Confirm new email",
            securityNote:
                "This link is personal and expires in 24 hours. Don't share it.",
            footerNote: "If you didn't request the change, ignore this email.",
        },
        alreadyRegistered: {
            subject: "You already have a ConvoTalk account",
            preheader: "Log in to continue on ConvoTalk",
            heading: "You already have an account!",
            subtitle: "Log in to pick up where you left off.",
            paragraphs: [
                "We received a sign-up attempt with this email, but it's already in use on ConvoTalk.",
                "You already have an account. Log in to continue.",
            ],
            ctaLabel: "Log in",
            securityNote:
                "If this wasn't you, you can safely ignore this email.",
            footerNote:
                "Forgot your password? Reset it on the login screen. If this wasn't you, ignore this email.",
        },
        passwordReset: {
            subject: "Password reset - ConvoTalk",
            preheader: "Reset your ConvoTalk password",
            heading: (name) => `Hi, ${name}!`,
            subtitle: "Choose a new password to keep your account secure.",
            paragraphs: [
                "We received a request to reset the password for your ConvoTalk account.",
                "To set a new password, click the button below.",
                "This link is valid for 1 hour. If you didn't request a reset, ignore this email and your password will stay the same.",
            ],
            ctaLabel: "Reset password",
            securityNote:
                "This link is personal and expires in 1 hour. Don't share it.",
            footerNote: "If you didn't request a password reset, ignore this email.",
        },
    },
    es: {
        htmlLang: "es",
        footerTagline: "Conversa en tiempo real",
        fallbackPrefix:
            "Si el botón no funciona, copia y pega este enlace en tu navegador:",
        verification: {
            subject: "Confirma tu correo electrónico - ConvoTalk",
            preheader: "Confirma tu correo para empezar a usar ConvoTalk",
            heading: (name) => `¡Hola, ${name}!`,
            subtitle: "Un paso rápido para empezar a conversar en ConvoTalk.",
            paragraphs: [
                "Gracias por crear tu cuenta de ConvoTalk. Nos alegra tenerte aquí.",
                "Para empezar a usar la aplicación, confirma tu correo con el botón de abajo.",
            ],
            ctaLabel: "Confirmar correo",
            securityNote:
                "Este enlace es personal de tu cuenta. No lo compartas con nadie.",
            footerNote: "Si no creaste una cuenta, ignora este mensaje.",
        },
        emailChange: {
            subject: "Confirma tu nuevo correo - ConvoTalk",
            preheader: "Confirma tu nuevo correo en ConvoTalk",
            heading: (name) => `¡Hola, ${name}!`,
            subtitle: "Confirma la nueva dirección de tu cuenta de ConvoTalk.",
            paragraphs: [
                "Recibimos una solicitud para cambiar el correo de tu cuenta de ConvoTalk.",
                "Para confirmar el nuevo correo, haz clic en el botón de abajo.",
                "Este enlace es válido durante 24 horas. Si no solicitaste este cambio, ignora este mensaje.",
            ],
            ctaLabel: "Confirmar nuevo correo",
            securityNote:
                "Este enlace es personal y caduca en 24 horas. No lo compartas.",
            footerNote: "Si no solicitaste el cambio, ignora este mensaje.",
        },
        alreadyRegistered: {
            subject: "Ya tienes una cuenta en ConvoTalk",
            preheader: "Inicia sesión para continuar en ConvoTalk",
            heading: "¡Ya tienes una cuenta!",
            subtitle: "Inicia sesión para continuar donde lo dejaste.",
            paragraphs: [
                "Recibimos un intento de registro con este correo, pero ya está en uso en ConvoTalk.",
                "Ya tienes una cuenta. Inicia sesión para continuar.",
            ],
            ctaLabel: "Iniciar sesión",
            securityNote:
                "Si no fuiste tú, puedes ignorar este mensaje.",
            footerNote:
                "¿Olvidaste tu contraseña? Restablécala en la pantalla de inicio de sesión. Si no fuiste tú, ignora este mensaje.",
        },
        passwordReset: {
            subject: "Restablecimiento de contraseña - ConvoTalk",
            preheader: "Restablece tu contraseña en ConvoTalk",
            heading: (name) => `¡Hola, ${name}!`,
            subtitle:
                "Elige una nueva contraseña para mantener tu cuenta segura.",
            paragraphs: [
                "Recibimos una solicitud para restablecer la contraseña de tu cuenta de ConvoTalk.",
                "Para definir una nueva contraseña, haz clic en el botón de abajo.",
                "Este enlace es válido durante 1 hora. Si no solicitaste el restablecimiento, ignora este mensaje y tu contraseña seguirá igual.",
            ],
            ctaLabel: "Restablecer contraseña",
            securityNote:
                "Este enlace es personal y caduca en 1 hora. No lo compartas.",
            footerNote:
                "Si no solicitaste restablecer la contraseña, ignora este mensaje.",
        },
    },
    "pt-BR": {
        htmlLang: "pt-BR",
        footerTagline: "Converse em tempo real",
        fallbackPrefix:
            "Se o botão não funcionar, copie e cole este link no seu navegador:",
        verification: {
            subject: "Confirme seu email - ConvoTalk",
            preheader: "Confirme seu email para começar a usar o ConvoTalk",
            heading: (name) => `Olá, ${name}!`,
            subtitle: "Um passo rápido para começar a conversar no ConvoTalk.",
            paragraphs: [
                "Obrigado por criar sua conta no ConvoTalk. Estamos felizes em ter você por aqui.",
                "Para começar a usar, confirme seu email clicando no botão abaixo.",
            ],
            ctaLabel: "Confirmar email",
            securityNote:
                "Este link é pessoal da sua conta. Não compartilhe com ninguém.",
            footerNote: "Se você não criou uma conta, ignore este email.",
        },
        emailChange: {
            subject: "Confirme seu novo email - ConvoTalk",
            preheader: "Confirme seu novo email no ConvoTalk",
            heading: (name) => `Olá, ${name}!`,
            subtitle: "Confirme o novo endereço da sua conta no ConvoTalk.",
            paragraphs: [
                "Recebemos uma solicitação para alterar o email da sua conta no ConvoTalk.",
                "Para confirmar o novo email, clique no botão abaixo.",
                "Este link é válido por 24 horas. Se você não solicitou esta alteração, ignore este email.",
            ],
            ctaLabel: "Confirmar novo email",
            securityNote:
                "Este link é pessoal e expira em 24 horas. Não compartilhe.",
            footerNote: "Se você não solicitou a alteração, ignore este email.",
        },
        alreadyRegistered: {
            subject: "Você já tem conta no ConvoTalk",
            preheader: "Faça login para continuar no ConvoTalk",
            heading: "Você já tem conta!",
            subtitle: "Faça login para continuar de onde parou.",
            paragraphs: [
                "Recebemos uma tentativa de cadastro com este email, mas ele já está em uso no ConvoTalk.",
                "Você já tem conta. Faça login para continuar.",
            ],
            ctaLabel: "Fazer login",
            securityNote: "Se não foi você, pode ignorar este email.",
            footerNote:
                "Esqueceu a senha? Redefina em sua tela de login. Se não foi você, ignore este email.",
        },
        passwordReset: {
            subject: "Redefinição de senha - ConvoTalk",
            preheader: "Redefina sua senha no ConvoTalk",
            heading: (name) => `Olá, ${name}!`,
            subtitle: "Escolha uma nova senha para manter sua conta segura.",
            paragraphs: [
                "Recebemos uma solicitação para redefinir a senha da sua conta no ConvoTalk.",
                "Para definir uma nova senha, clique no botão abaixo.",
                "Este link é válido por 1 hora. Se você não solicitou a redefinição, ignore este email e sua senha continuará inalterada.",
            ],
            ctaLabel: "Redefinir senha",
            securityNote:
                "Este link é pessoal e expira em 1 hora. Não compartilhe.",
            footerNote:
                "Se você não solicitou a redefinição de senha, ignore este email.",
        },
    },
    fr: {
        htmlLang: "fr",
        footerTagline: "Discutez en temps réel",
        fallbackPrefix:
            "Si le bouton ne fonctionne pas, copiez et collez ce lien dans votre navigateur :",
        verification: {
            subject: "Confirmez votre adresse e-mail - ConvoTalk",
            preheader:
                "Confirmez votre adresse e-mail pour commencer à utiliser ConvoTalk",
            heading: (name) => `Bonjour ${name} !`,
            subtitle: "Une étape rapide pour commencer à discuter sur ConvoTalk.",
            paragraphs: [
                "Merci d'avoir créé votre compte ConvoTalk. Nous sommes ravis de vous accueillir.",
                "Pour commencer, confirmez votre adresse e-mail en cliquant sur le bouton ci-dessous.",
            ],
            ctaLabel: "Confirmer l'e-mail",
            securityNote:
                "Ce lien est personnel à votre compte. Ne le partagez avec personne.",
            footerNote: "Si vous n'avez pas créé de compte, ignorez cet e-mail.",
        },
        emailChange: {
            subject: "Confirmez votre nouvelle adresse e-mail - ConvoTalk",
            preheader: "Confirmez votre nouvelle adresse e-mail sur ConvoTalk",
            heading: (name) => `Bonjour ${name} !`,
            subtitle: "Confirmez la nouvelle adresse de votre compte ConvoTalk.",
            paragraphs: [
                "Nous avons reçu une demande de modification de l'adresse e-mail de votre compte ConvoTalk.",
                "Pour confirmer la nouvelle adresse, cliquez sur le bouton ci-dessous.",
                "Ce lien est valable pendant 24 heures. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
            ],
            ctaLabel: "Confirmer la nouvelle adresse",
            securityNote:
                "Ce lien est personnel et expire dans 24 heures. Ne le partagez pas.",
            footerNote:
                "Si vous n'êtes pas à l'origine de la modification, ignorez cet e-mail.",
        },
        alreadyRegistered: {
            subject: "Vous avez déjà un compte ConvoTalk",
            preheader: "Connectez-vous pour continuer sur ConvoTalk",
            heading: "Vous avez déjà un compte !",
            subtitle: "Connectez-vous pour reprendre là où vous en étiez.",
            paragraphs: [
                "Nous avons reçu une tentative d'inscription avec cette adresse, mais elle est déjà utilisée sur ConvoTalk.",
                "Vous avez déjà un compte. Connectez-vous pour continuer.",
            ],
            ctaLabel: "Se connecter",
            securityNote:
                "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
            footerNote:
                "Mot de passe oublié ? Réinitialisez-le depuis l'écran de connexion. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
        },
        passwordReset: {
            subject: "Réinitialisation du mot de passe - ConvoTalk",
            preheader: "Réinitialisez votre mot de passe ConvoTalk",
            heading: (name) => `Bonjour ${name} !`,
            subtitle:
                "Choisissez un nouveau mot de passe pour sécuriser votre compte.",
            paragraphs: [
                "Nous avons reçu une demande de réinitialisation du mot de passe de votre compte ConvoTalk.",
                "Pour définir un nouveau mot de passe, cliquez sur le bouton ci-dessous.",
                "Ce lien est valable pendant 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail et votre mot de passe restera inchangé.",
            ],
            ctaLabel: "Réinitialiser le mot de passe",
            securityNote:
                "Ce lien est personnel et expire dans 1 heure. Ne le partagez pas.",
            footerNote:
                "Si vous n'avez pas demandé de réinitialisation, ignorez cet e-mail.",
        },
    },
};

export function getEmailCopy(language?: string | null): EmailCopy {
    return EMAIL_COPY[normalizeLanguage(language)] ?? EMAIL_COPY[DEFAULT_LANGUAGE];
}
