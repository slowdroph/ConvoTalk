const sizeClasses = {
    xs: "h-2 w-2",
    sm: "h-2.5 w-2.5",
    md: "h-3 w-3",
    lg: "h-3.5 w-3.5",
} as const;

interface PresenceDotProps {
    online: boolean;
    size?: keyof typeof sizeClasses;
    label?: string;
    borderClassName?: string;
    className?: string;
}

export default function PresenceDot({
    online,
    size = "md",
    label,
    borderClassName = "border-surface-container",
    className = "",
}: PresenceDotProps) {
    return (
        <span
            role={label ? "status" : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={`inline-block shrink-0 rounded-full border-2 ${
                online ? "bg-presence-online" : "bg-presence-offline"
            } ${sizeClasses[size]} ${borderClassName} ${className}`.trim()}
        />
    );
}
