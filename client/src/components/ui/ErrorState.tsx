import type { ReactNode } from "react";

interface ErrorStateProps {
    message: string;
    action?: ReactNode;
    className?: string;
}

export default function ErrorState({
    message,
    action,
    className = "",
}: ErrorStateProps) {
    return (
        <div
            role="alert"
            className={`rounded-xl border border-outline-variant bg-surface-container p-8 text-center ${className}`.trim()}
        >
            <p className="text-sm text-error">{message}</p>
            {action && <div className="mt-3 flex justify-center">{action}</div>}
        </div>
    );
}
