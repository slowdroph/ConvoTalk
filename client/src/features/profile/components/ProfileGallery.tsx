import { cardPaddingClasses, cardSurfaceClasses } from "../../../components/ui/cardStyles";
import { useTranslation } from "react-i18next";
import type { Post } from "../../../types";
import ImageLightbox from "../../../components/ui/ImageLightbox";

interface ProfileGalleryProps {
    images: Post[];
    loading: boolean;
    error: string | null;
    onRetry?: () => void;
}

export default function ProfileGallery({
    images,
    loading,
    error,
    onRetry,
}: ProfileGalleryProps) {
    const { t } = useTranslation("profile");

    return (
        <section
            aria-label={t("gallery.aria")}
            className={`${cardSurfaceClasses} ${cardPaddingClasses}`}
        >
            <div className="flex items-center gap-2">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5 text-primary "
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                </svg>
                <h2 className="text-base font-bold text-on-surface ">
                    {t("gallery.title")}
                </h2>
                {images.length > 0 && (
                    <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-xs font-medium text-on-surface-variant  ">
                        {images.length}
                    </span>
                )}
            </div>

            {loading ? (
                <div className="mt-3 grid grid-cols-3 gap-2">
                    {Array.from({ length: 6 }).map((_, index) => (
                        <div
                            key={index}
                            className="aspect-square animate-pulse rounded-lg bg-surface-container-highest "
                        />
                    ))}
                </div>
            ) : error ? (
                <div className="mt-3 flex flex-col items-start gap-2">
                    <p className="text-xs text-error ">
                        {error}
                    </p>
                    {onRetry && (
                        <button
                            type="button"
                            onClick={onRetry}
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-high px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-highest    "
                        >
                            {t("common:actions.retry")}
                        </button>
                    )}
                </div>
            ) : images.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-outline-variant p-4 text-center text-xs text-on-surface-variant  ">
                    {t("gallery.empty")}
                </p>
            ) : (
                <ul className="mt-3 grid grid-cols-3 gap-2">
                    {images.map((post) => (
                        <li key={post._id}>
                            {post.image && (
                                <ImageLightbox
                                    src={post.image.url}
                                    alt={
                                        post.content
                                            ? post.content.slice(0, 80)
                                            : t("gallery.imageFallback")
                                    }
                                    className="group relative block aspect-square w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-container-high  "
                                    imageClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
