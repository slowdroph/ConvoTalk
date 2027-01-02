import { useLocalizedActivityBadge } from "../useLocalizedActivityBadge";

interface ActivityBadgeProps {
    className?: string;
}

export default function ActivityBadge({ className = "" }: ActivityBadgeProps) {
    const { model } = useLocalizedActivityBadge();
    if (!model.showNumber || model.displayText === null) return null;

    return (
        <span
            aria-hidden="true"
            data-activity-badge={model.kind}
            data-stale={model.stale ? "true" : undefined}
            className={`inline-flex items-center justify-center rounded-full bg-primary px-1.5 text-center text-xs font-semibold leading-4 text-on-primary ${
                model.stale ? "ring-1 ring-warning-border" : ""
            } ${className}`.trim()}
        >
            {model.displayText}
        </span>
    );
}
