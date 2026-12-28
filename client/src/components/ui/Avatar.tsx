const SIZE_CLASSES = {
    xs: "w-5 h-5 text-xs",
    sm: "w-8 h-8 text-sm",
    md: "w-10 h-10 text-base",
    card: "w-12 h-12 text-lg",
    lg: "w-20 h-20 text-2xl",
} as const;

const COLORS = [
    "bg-identity-1 text-on-identity-1",
    "bg-identity-2 text-on-identity-2",
    "bg-identity-3 text-on-identity-3",
    "bg-identity-4 text-on-identity-4",
    "bg-identity-5 text-on-identity-5",
    "bg-identity-6 text-on-identity-6",
    "bg-identity-7 text-on-identity-7",
    "bg-identity-8 text-on-identity-8",
];

function getColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return COLORS[Math.abs(hash) % COLORS.length];
}

interface AvatarProps {
    src?: string;
    name: string;
    size?: "xs" | "sm" | "md" | "card" | "lg";
    className?: string;
}

export default function Avatar({
    src,
    name,
    size = "md",
    className = "",
}: AvatarProps) {
    const sizeClass = SIZE_CLASSES[size];
    const initial = name.charAt(0).toUpperCase();

    if (src) {
        return (
            <img
                src={src}
                alt={name}
                className={`${sizeClass} rounded-full object-cover shrink-0 ${className}`}
            />
        );
    }

    return (
        <div
            className={`${sizeClass} ${getColor(name)} rounded-full flex items-center justify-center font-bold shrink-0 ${className}`}
        >
            {initial}
        </div>
    );
}
