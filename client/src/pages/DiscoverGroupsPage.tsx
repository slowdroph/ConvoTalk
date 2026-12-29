import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useToast } from "../contexts/ToastContext";
import { usePageTitle } from "../hooks/usePageTitle";
import { useRooms } from "../hooks/useRooms";
import { getErrorMessage } from "../utils/errors";
import DiscoverTabs from "../features/discover/components/DiscoverTabs";
import { FOCUS_RING } from "../features/discover/utils";
import CreateGroupDialog from "../features/groups/components/CreateGroupDialog";
import GroupActiveFilters from "../features/groups/components/GroupActiveFilters";
import GroupFilters from "../features/groups/components/GroupFilters";
import GroupFiltersSheet from "../features/groups/components/GroupFiltersSheet";
import GroupPreviewDialog from "../features/groups/components/GroupPreviewDialog";
import GroupSearchBar from "../features/groups/components/GroupSearchBar";
import PublicGroupResults from "../features/groups/components/PublicGroupResults";
import { useGroupParams } from "../features/groups/hooks/useGroupParams";
import { usePublicGroups } from "../features/groups/hooks/usePublicGroups";
import { joinPublicGroup } from "../features/groups/services/groupsApi";
import { countActiveGroupFilters } from "../features/groups/utils";

export default function DiscoverGroupsPage() {
    const { t } = useTranslation("discover");
    usePageTitle(t("groupsTitle"));
    const navigate = useNavigate();
    const { showToast } = useToast();
    const { loadRooms } = useRooms();
    const { filters, updateFilters, clearFilters, hasFilters } =
        useGroupParams();
    const {
        groups,
        mode,
        loading,
        loadingMore,
        error,
        hasMore,
        loadMore,
        retry,
        retryLoadMore,
    } = usePublicGroups(filters);

    const [joiningId, setJoiningId] = useState<string | null>(null);
    const [previewId, setPreviewId] = useState<string | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const activeFilterCount = countActiveGroupFilters(filters);
    const filtersButtonRef = useRef<HTMLButtonElement>(null);
    const closeFilters = useCallback(() => {
        setFiltersOpen(false);
        filtersButtonRef.current?.focus();
    }, []);

    const handleGroupCreated = useCallback(
        async (roomId: string) => {
            try {
                await loadRooms();
            } catch {
                // Chat's recovery path handles a failed room refresh.
            }
            navigate(`/chat/${roomId}`);
        },
        [loadRooms, navigate],
    );

    const handleJoin = useCallback(
        async (groupId: string) => {
            if (joiningId) return;
            setJoiningId(groupId);
            try {
                const { room } = await joinPublicGroup(groupId);
                await loadRooms();
                setPreviewId(null);
                navigate(`/chat/${room._id}`);
            } catch (err) {
                showToast({
                    type: "error",
                    message: getErrorMessage(err, t("groups.errors.join")),
                });
            } finally {
                setJoiningId(null);
            }
        },
        [joiningId, loadRooms, navigate, showToast, t],
    );

    return (
        <div className="flex h-full min-h-0 flex-col bg-background">
            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 pb-8 sm:px-6 lg:py-8">
                    <header className="flex flex-col gap-1">
                        <h1 className="text-2xl font-bold tracking-tight text-on-surface ">
                            {t("groupsTitle")}
                        </h1>
                        <p className="mt-0.5 text-sm text-on-surface-variant ">
                            {t("groups.subtitle")}
                        </p>
                        <div className="mt-2">
                            <DiscoverTabs />
                        </div>
                    </header>

                    <div className="flex flex-col gap-3">
                        <GroupSearchBar
                            value={filters.q}
                            onSearch={(q) => updateFilters({ q })}
                        />
                        <GroupActiveFilters
                            filters={filters}
                            onChange={updateFilters}
                        />
                        <button
                            ref={filtersButtonRef}
                            type="button"
                            onClick={() => setFiltersOpen(true)}
                            aria-haspopup="dialog"
                            className={`inline-flex min-h-11 items-center self-start rounded-xl border border-outline-variant px-3 text-xs font-medium text-on-surface   lg:hidden ${FOCUS_RING}`}
                        >
                            {t("filters.open", { count: activeFilterCount })}
                        </button>
                    </div>

                    <div className="grid grid-cols-12 items-start gap-6">
                        <aside
                            aria-label={t("filters.title")}
                            className="custom-scrollbar sticky top-6 hidden max-h-[calc(100vh-3rem)] self-start overflow-y-auto pr-1 lg:col-span-4 lg:block xl:col-span-3"
                        >
                            <GroupFilters
                                value={filters}
                                hasFilters={hasFilters}
                                onChange={updateFilters}
                                onClear={clearFilters}
                            />
                        </aside>

                        <div className="col-span-12 lg:col-span-8 xl:col-span-9">
                            <PublicGroupResults
                                groups={groups}
                                mode={mode}
                                loading={loading}
                                loadingMore={loadingMore}
                                error={error}
                                hasMore={hasMore}
                                hasFilters={hasFilters}
                                sort={filters.sort}
                                joiningId={joiningId}
                                onSortChange={(sort) =>
                                    updateFilters({ sort })
                                }
                                onPreview={(group) => setPreviewId(group._id)}
                                onJoin={(group) => void handleJoin(group._id)}
                                onLoadMore={() => void loadMore()}
                                onRetry={retry}
                                onRetryMore={retryLoadMore}
                                onClearFilters={clearFilters}
                                onCreateGroup={() => setCreateOpen(true)}
                            />
                        </div>
                    </div>
                </div>
            </div>

            <GroupFiltersSheet
                open={filtersOpen}
                onClose={closeFilters}
                value={filters}
                hasFilters={hasFilters}
                onChange={updateFilters}
                onClear={clearFilters}
            />

            <GroupPreviewDialog
                groupId={previewId}
                joining={previewId !== null && joiningId === previewId}
                onClose={() => setPreviewId(null)}
                onJoin={(groupId) => void handleJoin(groupId)}
            />

            <CreateGroupDialog
                isOpen={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={(roomId) => void handleGroupCreated(roomId)}
            />
        </div>
    );
}
