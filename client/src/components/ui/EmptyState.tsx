import type { ReactNode } from "react";

interface EmptyStateProps {
    title: string;
    description?: string;
    icon?: ReactNode;
    action?: ReactNode;
    className?: string;
}

export default function EmptyState({
    title,
    description,
    icon,
    action,
    className = "",
}: EmptyStateProps) {
    return (
        <div
            role="status"
            className={`rounded-xl border border-outline-variant bg-surface-container p-8 text-center ${className}`.trim()}
        >
            {icon && (
                <div className="mb-3 flex justify-center text-on-surface-variant">
                    {icon}
                </div>
            )}
            <h2 className="text-sm font-semibold text-on-surface">{title}</h2>
            {description && (
                <p className="mt-1 text-xs text-on-surface-variant">
                    {description}
                </p>
            )}
            {action && <div className="mt-3 flex justify-center">{action}</div>}
        </div>
    );
}
