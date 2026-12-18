import {
    getLanguageCountryCode,
    type LanguageId,
} from "@shared/profile";
import CountryFlag from "./CountryFlag";

interface LanguageFlagProps {
    language: LanguageId;
    fallbackEmoji?: string;
    className?: string;
}

export default function LanguageFlag({
    language,
    fallbackEmoji,
    className = "h-3 w-4",
}: LanguageFlagProps) {
    const country = getLanguageCountryCode(language);

    if (!country) {
        return (
            <span
                aria-hidden="true"
                className={`inline-flex items-center ${className}`}
            >
                {fallbackEmoji}
            </span>
        );
    }

    return (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center">
            <CountryFlag country={country} className={className} />
        </span>
    );
}