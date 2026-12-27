import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { useSocket } from "../hooks/useSocket";
import { useToast } from "../contexts/ToastContext";
import { createDirectRoom } from "../services/rooms";
import { getErrorMessage } from "../utils/errors";
import DiscoverActiveFilters from "../features/discover/components/DiscoverActiveFilters";
import DiscoverFilters from "../features/discover/components/DiscoverFilters";
import DiscoverFiltersSheet from "../features/discover/components/DiscoverFiltersSheet";
import DiscoverResults from "../features/discover/components/DiscoverResults";
import DiscoverSearchBar from "../features/discover/components/DiscoverSearchBar";
import DiscoverTabs from "../features/discover/components/DiscoverTabs";
import { useDiscover } from "../features/discover/hooks/useDiscover";
import { useDiscoverParams } from "../features/discover/hooks/useDiscoverParams";
import { countActiveDiscoverFilters, FOCUS_RING } from "../features/discover/utils";
import type { DiscoverUser, FriendshipState } from "../types";

export default function DiscoverPage() {
    const { t } = useTranslation("discover");
    usePageTitle(t("title"));
    const navigate = useNavigate();
    const { onlineUsers } = useSocket();
    const { showToast } = useToast();
    const { filters, updateFilters, clearFilters, hasFilters } =
        useDiscoverParams();
    const {
        users,
        mode,
        loading,
        loadingMore,
        error,
        hasMore,
        loadMore,
        retry,
        retryLoadMore,
    } = useDiscover(filters);

    const [busyId, setBusyId] = useState<string | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [friendshipOverrides, setFriendshipOverrides] = useState<
        Record<string, FriendshipState>
    >({});
    const activeFilterCount = countActiveDiscoverFilters(filters);
    const filtersButtonRef = useRef<HTMLButtonElement>(null);
    const closeFilters = useCallback(() => {
        setFiltersOpen(false);
        filtersButtonRef.current?.focus();
    }, []);

    const onlineIds = useMemo(
        () => new Set(onlineUsers.map((user) => user.userId)),
        [onlineUsers],
    );

    const handleStartConversation = async (user: DiscoverUser) => {
        if (busyId) return;
        setBusyId(user._id);

        try {
            const room = await createDirectRoom(user._id);
            navigate(`/chat/${room._id}`);
        } catch (err) {
            showToast({
                type: "error",
                message: getErrorMessage(err, t("errors.startChat")),
            });
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-noir-base">
            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 pb-8 sm:px-6 lg:py-8">
                    <header className="flex flex-col gap-1">
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-noir-text-bright">
                            {t("title")}
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-noir-text-muted">
                            {t("subtitle")}
                        </p>
                        <div className="mt-2">
                            <DiscoverTabs />
                        </div>
                    </header>

                    <div className="flex flex-col gap-3">
                        <DiscoverSearchBar
                            value={filters.q}
                            onSearch={(q) => updateFilters({ q })}
                        />
                        <DiscoverActiveFilters
                            filters={filters}
                            onChange={updateFilters}
                        />
                        <button
                            ref={filtersButtonRef}
                            type="button"
                            onClick={() => setFiltersOpen(true)}
                            aria-haspopup="dialog"
                            className={`inline-flex min-h-11 items-center self-start rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 dark:border-noir-border dark:text-noir-text-bright lg:hidden ${FOCUS_RING}`}
                        >
                            {t("filters.open", { count: activeFilterCount })}
                        </button>
                    </div>

                    <div className="grid grid-cols-12 items-start gap-6">
                        <aside
                            aria-label={t("filters.title")}
                            className="custom-scrollbar sticky top-6 hidden max-h-[calc(100vh-3rem)] self-start overflow-y-auto pr-1 lg:col-span-4 lg:block xl:col-span-3"
                        >
                            <DiscoverFilters
                                value={filters}
                                hasFilters={hasFilters}
                                onChange={updateFilters}
                                onClear={clearFilters}
                            />
                        </aside>

                        <div className="col-span-12 lg:col-span-8 xl:col-span-9">
                            <DiscoverResults
                                users={users}
                                mode={mode}
                                loading={loading}
                                loadingMore={loadingMore}
                                error={error}
                                hasMore={hasMore}
                                hasFilters={hasFilters}
                                sort={filters.sort}
                                onlineIds={onlineIds}
                                busyId={busyId}
                                friendshipOverrides={friendshipOverrides}
                                onFriendshipChange={(userId, next) =>
                                    setFriendshipOverrides((prev) => ({
                                        ...prev,
                                        [userId]: next,
                                    }))
                                }
                                onSortChange={(sort) => updateFilters({ sort })}
                                onStartConversation={(user) =>
                                    void handleStartConversation(user)
                                }
                                onLoadMore={() => void loadMore()}
                                onRetry={retry}
                                onRetryMore={retryLoadMore}
                                onClearFilters={clearFilters}
                            />
                        </div>
                    </div>
                </div>
            </div>

            <DiscoverFiltersSheet
                open={filtersOpen}
                onClose={closeFilters}
                value={filters}
                hasFilters={hasFilters}
                onChange={updateFilters}
                onClear={clearFilters}
            />
        </div>
    );
}
