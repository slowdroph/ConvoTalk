import type { ReactNode } from "react";

const GENDER_PATHS: Record<string, ReactNode> = {
    woman: (
        <>
            <circle cx="12" cy="9" r="4.5" />
            <path d="M12 13.5V21M9 18h6" />
        </>
    ),
    man: (
        <>
            <circle cx="10" cy="14" r="4.5" />
            <path d="M13.2 10.8L20 4M15 4h5v5" />
        </>
    ),
    nonbinary: (
        <>
            <circle cx="10.5" cy="13.5" r="4.5" />
            <path d="M13.7 10.3L20 4M15 4h5v5M10.5 18v3.5M8 20h5" />
        </>
    ),
    other: <path d="M12 3l2.3 5.7L20 11l-5.7 2.3L12 19l-2.3-5.7L4 11l5.7-2.3z" />,
    prefer_not_to_say: (
        <>
            <circle cx="12" cy="12" r="8" />
            <path d="M6.3 17.7L17.7 6.3" />
        </>
    ),
};

interface GenderIconProps {
    id: string;
    className?: string;
}

export default function GenderIcon({
    id,
    className = "h-4 w-4",
}: GenderIconProps) {
    const paths = GENDER_PATHS[id];
    if (!paths) return null;

    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.8}
            aria-hidden="true"
        >
            {paths}
        </svg>
    );
}
