import { useEffect, useState } from "react";
import api from "../../services/api";
import type { LinkPreview } from "../../types";

interface LinkPreviewCardProps {
    url: string;
}

const previewCache = new Map<string, LinkPreview>();

export default function LinkPreviewCard({ url }: LinkPreviewCardProps) {
    const [preview, setPreview] = useState<LinkPreview | null>(
        () => previewCache.get(url) ?? null,
    );
    const [error, setError] = useState(false);

    useEffect(() => {
        let cancelled = false;
        api.post("/links/preview", { url })
            .then(({ data }) => {
                if (!cancelled) {
                    previewCache.set(url, data);
                    setPreview(data);
                }
            })
            .catch(() => {
                if (!cancelled) setError(true);
            });
        return () => {
            cancelled = true;
        };
    }, [url]);

    if (error || !preview) return null;

    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container-high hover:bg-surface-container-high transition-colors max-w-full sm:max-w-72"
        >
            {preview.image && (
                <img
                    src={preview.image}
                    alt=""
                    loading="lazy"
                    onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                    }}
                    className="w-full h-32 object-cover"
                />
            )}
            <div className="p-2 min-w-0">
                <p className="text-xs text-on-surface-variant truncate">
                    {new URL(preview.url).hostname}
                </p>
                <p className="text-sm text-on-surface font-medium truncate">
                    {preview.title}
                </p>
                {preview.description && (
                    <p className="text-xs text-on-surface-variant line-clamp-2">
                        {preview.description}
                    </p>
                )}
            </div>
        </a>
    );
}
