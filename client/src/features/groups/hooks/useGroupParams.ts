import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
    hasActiveGroupFilters,
    parseGroupFilters,
    serializeGroupFilters,
    type GroupFilterState,
} from "../utils";

export function useGroupParams() {
    const [searchParams, setSearchParams] = useSearchParams();
    const filters = useMemo(
        () => parseGroupFilters(searchParams),
        [searchParams],
    );

    const updateFilters = useCallback(
        (patch: Partial<GroupFilterState>) => {
            setSearchParams(
                (prev) => {
                    const next = {
                        ...parseGroupFilters(prev),
                        ...patch,
                    };
                    return serializeGroupFilters(next);
                },
                { replace: true },
            );
        },
        [setSearchParams],
    );

    const clearFilters = useCallback(() => {
        updateFilters({
            interests: [],
            activeWithin: null,
        });
    }, [updateFilters]);

    return {
        filters,
        updateFilters,
        clearFilters,
        hasFilters: hasActiveGroupFilters(filters),
    };
}
