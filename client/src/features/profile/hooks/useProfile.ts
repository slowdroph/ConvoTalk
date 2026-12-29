import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCacheScope } from "../../../hooks/useCacheScope";
import {
    getCacheEntry,
    removeCacheEntry,
    setCacheEntry,
    type CacheEntry,
} from "../../../lib/dataCache";
import { getErrorMessage } from "../../../utils/errors";
import type { Post, ProfileStats, PublicProfile } from "../../../types";
import {
    getProfilePosts,
    getProfileStats,
    getPublicProfile,
} from "../services/profileApi";

function statusOf(err: unknown): number | undefined {
    if (err && typeof err === "object" && "response" in err) {
        return (err as { response?: { status?: number } }).response?.status;
    }
    return undefined;
}

function profileCacheKey(userId: string): string {
    return `profile:${userId}`;
}

function profileStatsCacheKey(userId: string): string {
    return `profile-stats:${userId}`;
}

function profileGalleryCacheKey(userId: string): string {
    return `profile-gallery:${userId}`;
}

interface ProfileSlice {
    userId: string;
    profile: PublicProfile | null;
    error: string | null;
    notFound: boolean;
}

interface StatsSlice {
    userId: string;
    stats: ProfileStats | null;
    loading: boolean;
}

export function useProfile(userId: string | null) {
    const { t } = useTranslation("profile");
    const scope = useCacheScope();
    const [profileSlice, setProfileSlice] = useState<ProfileSlice | null>(
        () => {
            if (!userId) return null;
            const cached = getCacheEntry<PublicProfile>(
                scope,
                profileCacheKey(userId),
            );
            return cached
                ? {
                      userId,
                      profile: cached.data,
                      error: null,
                      notFound: false,
                  }
                : null;
        },
    );
    const [statsSlice, setStatsSlice] = useState<StatsSlice | null>(() => {
        if (!userId) return null;
        const cached = getCacheEntry<ProfileStats>(
            scope,
            profileStatsCacheKey(userId),
        );
        return cached
            ? { userId, stats: cached.data, loading: false }
            : null;
    });
    const [reloadKey, setReloadKey] = useState(0);
    const localMutationRef = useRef(0);

    useEffect(() => {
        if (!userId) return;

        let active = true;
        const mutationVersion = localMutationRef.current;
        const profileKey = profileCacheKey(userId);
        const statsKey = profileStatsCacheKey(userId);
        const cachedProfile = getCacheEntry<PublicProfile>(scope, profileKey);
        const cachedStats = getCacheEntry<ProfileStats>(scope, statsKey);

        getPublicProfile(userId)
            .then((data) => {
                if (
                    !active ||
                    localMutationRef.current !== mutationVersion
                ) {
                    return;
                }
                setCacheEntry(scope, profileKey, data);
                setProfileSlice({
                    userId,
                    profile: data,
                    error: null,
                    notFound: false,
                });
            })
            .catch((err: unknown) => {
                if (
                    !active ||
                    localMutationRef.current !== mutationVersion
                ) {
                    return;
                }
                if (statusOf(err) === 404) {
                    removeCacheEntry(scope, profileKey);
                    setProfileSlice({
                        userId,
                        profile: null,
                        notFound: true,
                        error: null,
                    });
                    return;
                }
                if (!cachedProfile) {
                    setProfileSlice({
                        userId,
                        profile: null,
                        notFound: false,
                        error: getErrorMessage(err, t("page.loadError")),
                    });
                }
            });

        getProfileStats(userId)
            .then((data) => {
                if (!active) return;
                setCacheEntry(scope, statsKey, data);
                setStatsSlice({ userId, stats: data, loading: false });
            })
            .catch(() => {
                if (active && !cachedStats) {
                    setStatsSlice({ userId, stats: null, loading: false });
                }
            });

        return () => {
            active = false;
        };
    }, [userId, reloadKey, scope, t]);

    const reload = useCallback(() => {
        setReloadKey((key) => key + 1);
    }, []);

    const applyProfilePatch = useCallback(
        (patch: Partial<PublicProfile>) => {
            if (!userId) return;
            localMutationRef.current += 1;
            const key = profileCacheKey(userId);
            setProfileSlice((previous) => {
                const cached = getCacheEntry<PublicProfile>(scope, key);
                const base =
                    (previous &&
                    previous.userId === userId &&
                    previous.profile
                        ? previous.profile
                        : null) ??
                    cached?.data ??
                    null;
                if (!base) return previous;
                const next = { ...base, ...patch };
                setCacheEntry(scope, key, next);
                return {
                    userId,
                    profile: next,
                    error: null,
                    notFound: false,
                };
            });
        },
        [scope, userId],
    );

    const refreshStats = useCallback(async () => {
        if (!userId) return;
        const statsKey = profileStatsCacheKey(userId);
        const cached = getCacheEntry<ProfileStats>(scope, statsKey);
        if (!cached) {
            setStatsSlice({ userId, stats: null, loading: true });
        }
        try {
            const data = await getProfileStats(userId);
            setCacheEntry(scope, statsKey, data);
            setStatsSlice({ userId, stats: data, loading: false });
        } catch {
            const fallback =
                cached ?? getCacheEntry<ProfileStats>(scope, statsKey);
            setStatsSlice(
                fallback
                    ? { userId, stats: fallback.data, loading: false }
                    : { userId, stats: null, loading: false },
            );
        }
    }, [scope, userId]);

    const cachedProfileNow: CacheEntry<PublicProfile> | undefined = userId
        ? getCacheEntry<PublicProfile>(scope, profileCacheKey(userId))
        : undefined;
    const cachedStatsNow: CacheEntry<ProfileStats> | undefined = userId
        ? getCacheEntry<ProfileStats>(scope, profileStatsCacheKey(userId))
        : undefined;

    const currentProfile =
        profileSlice && profileSlice.userId === userId
            ? profileSlice
            : cachedProfileNow
              ? {
                    userId: userId as string,
                    profile: cachedProfileNow.data,
                    error: null,
                    notFound: false,
                }
              : null;
    const currentStats =
        statsSlice && statsSlice.userId === userId
            ? statsSlice
            : cachedStatsNow
              ? {
                    userId: userId as string,
                    stats: cachedStatsNow.data,
                    loading: false,
                }
              : null;

    return {
        profile: currentProfile?.profile ?? null,
        stats: currentStats?.stats ?? null,
        loading: Boolean(userId) && !currentProfile,
        statsLoading:
            Boolean(userId) && (!currentStats || currentStats.loading),
        error: currentProfile?.error ?? null,
        notFound: currentProfile?.notFound ?? false,
        applyProfilePatch,
        refreshStats,
        reload,
    };
}

interface GallerySlice {
    userId: string;
    refreshToken: string;
    images: Post[];
    error: string | null;
}

export function useProfileGallery(userId: string | null, refreshKey = 0) {
    const { t } = useTranslation("profile");
    const scope = useCacheScope();
    const [reloadKey, setReloadKey] = useState(0);
    const refreshToken = `${refreshKey}:${reloadKey}`;
    const [slice, setSlice] = useState<GallerySlice | null>(() => {
        if (!userId) return null;
        const cached = getCacheEntry<Post[]>(
            scope,
            profileGalleryCacheKey(userId),
        );
        return cached
            ? { userId, refreshToken, images: cached.data, error: null }
            : null;
    });

    useEffect(() => {
        if (!userId) return;

        let active = true;
        const cacheKey = profileGalleryCacheKey(userId);
        const cached = getCacheEntry<Post[]>(scope, cacheKey);

        getProfilePosts(userId, { limit: 12, media: true })
            .then((data) => {
                if (!active) return;
                setCacheEntry(scope, cacheKey, data.posts);
                setSlice({
                    userId,
                    refreshToken,
                    images: data.posts,
                    error: null,
                });
            })
            .catch((err: unknown) => {
                if (!active || cached) return;
                setSlice({
                    userId,
                    refreshToken,
                    images: [],
                    error: getErrorMessage(err, t("gallery.loadError")),
                });
            });

        return () => {
            active = false;
        };
    }, [userId, refreshToken, scope, t]);

    const cachedNow: CacheEntry<Post[]> | undefined = userId
        ? getCacheEntry<Post[]>(scope, profileGalleryCacheKey(userId))
        : undefined;
    const current =
        slice &&
        slice.userId === userId &&
        slice.refreshToken === refreshToken
            ? slice
            : cachedNow
              ? {
                    userId: userId as string,
                    refreshToken,
                    images: cachedNow.data,
                    error: null,
                }
              : null;

    const retry = useCallback(() => {
        setReloadKey((key) => key + 1);
    }, []);

    return {
        images: current?.images ?? [],
        loading: Boolean(userId) && !current,
        error: current?.error ?? null,
        retry,
    };
}
