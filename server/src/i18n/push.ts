import {
    DEFAULT_LANGUAGE,
    normalizeLanguage,
    type LanguageCode,
} from "../../../shared/i18n";

interface PushCopy {
    attachment: string;
    mention: (senderName: string) => string;
    friendRequest: (senderName: string) => string;
    friendAccepted: (senderName: string) => string;
}

const PUSH_COPY: Record<LanguageCode, PushCopy> = {
    "pt-BR": {
        attachment: "Enviou um anexo",
        mention: (name) => `@${name} mencionou você`,
        friendRequest: (name) => `${name} enviou um pedido de amizade`,
        friendAccepted: (name) => `${name} aceitou seu pedido de amizade`,
    },
    en: {
        attachment: "Sent an attachment",
        mention: (name) => `@${name} mentioned you`,
        friendRequest: (name) => `${name} sent you a friend request`,
        friendAccepted: (name) => `${name} accepted your friend request`,
    },
    es: {
        attachment: "Envió un archivo adjunto",
        mention: (name) => `@${name} te mencionó`,
        friendRequest: (name) => `${name} te envió una solicitud de amistad`,
        friendAccepted: (name) => `${name} aceptó tu solicitud de amistad`,
    },
    fr: {
        attachment: "A envoyé une pièce jointe",
        mention: (name) => `@${name} vous a mentionné`,
        friendRequest: (name) => `${name} vous a envoyé une demande d'ami`,
        friendAccepted: (name) => `${name} a accepté votre demande d'ami`,
    },
};

export function getPushCopy(language?: string | null): PushCopy {
    return PUSH_COPY[normalizeLanguage(language)] ?? PUSH_COPY[DEFAULT_LANGUAGE];
}