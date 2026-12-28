import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../contexts/ToastContext";
import type { PostStats, User } from "../../../types";
import Avatar from "../../../components/ui/Avatar";
import PresenceDot from "../../../components/ui/PresenceDot";
import {
    cardInteractiveClasses,
    cardPaddingClasses,
    cardSurfaceClasses,
} from "../../../components/ui/cardStyles";
import CountryFlag from "../../../components/ui/CountryFlag";
import { countryName } from "../../../i18n/catalogs";

interface FeedProfileCardProps {
    user: User;
    online: boolean;
    stats: PostStats | null;
    statsLoading?: boolean;
}

export default function FeedProfileCard({
    user,
    online,
    stats,
    statsLoading = false,
}: FeedProfileCardProps) {
    const { t } = useTranslation("feed");
    const { showToast } = useToast();
    const [copied, setCopied] = useState(false);

    const handleCopyId = async () => {
        if (!user.publicId) return;

        try {
            await navigator.clipboard.writeText(`#${user.publicId}`);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
            showToast({ type: "success", message: t("profileCard.idCopied") });
        } catch {
            showToast({
                type: "error",
                message: t("profileCard.idCopyError"),
            });
        }
    };

    return (
        <section
            aria-label={t("profileCard.aria")}
            className={`${cardSurfaceClasses} ${cardInteractiveClasses} ${cardPaddingClasses} relative overflow-hidden text-center`}
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-primary-soft blur-2xl"
            />

            <div className="relative mb-3 inline-block">
                <Avatar
                    src={user.avatar}
                    name={user.name}
                    size="lg"
                    className="ring-4 ring-outline-variant "
                />
                <PresenceDot
                    online={online}
                    size="lg"
                    label={
                        online ? t("profileCard.online") : t("profileCard.offline")
                    }
                    className="absolute bottom-0 right-1"
                />
            </div>

            <h2 className="flex items-center justify-center gap-1.5 text-base font-bold text-on-surface ">
                <span className="truncate">{user.name}</span>
                {user.country && (
                    <CountryFlag
                        country={user.country}
                        name={countryName(user.country)}
                        className="h-3.5 w-5"
                    />
                )}
            </h2>

            {user.publicId && (
                <button
                    type="button"
                    onClick={handleCopyId}
                    title={t("profileCard.copyIdTitle")}
                    aria-label={t("profileCard.copyId")}
                    className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-high px-2.5 font-mono text-xs text-on-surface-variant transition-colors hover:border-primary-border hover:text-primary    "
                >
                    <span>#{user.publicId}</span>
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-3 w-3"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                        />
                    </svg>
                    <span className="sr-only">
                        {copied
                            ? t("profileCard.idCopiedShort")
                            : t("profileCard.copyId")}
                    </span>
                </button>
            )}

            <dl className="mt-5 grid w-full grid-cols-2 gap-2 border-t border-outline-variant pt-4 ">
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-2  ">
                    <dd className="font-mono text-lg font-bold text-on-surface ">
                        {statsLoading ? "—" : (stats?.postCount ?? 0)}
                    </dd>
                    <dt className="text-xs font-medium text-on-surface-variant ">
                        {t("profileCard.posts")}
                    </dt>
                </div>
                <div className="rounded-xl border border-outline-variant bg-surface-container-low p-2  ">
                    <dd className="font-mono text-lg font-bold text-primary ">
                        {statsLoading ? "—" : (stats?.totalLikes ?? 0)}
                    </dd>
                    <dt className="text-xs font-medium text-on-surface-variant ">
                        {t("profileCard.likes")}
                    </dt>
                </div>
            </dl>

            <div className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs text-on-surface-variant   ">
                <PresenceDot
                    online={online}
                    size="xs"
                    className={online ? "animate-pulse" : ""}
                />
                {t("profileCard.status")}{" "}
                {online
                    ? t("profileCard.available")
                    : t("profileCard.offline")}
            </div>
        </section>
    );
}
