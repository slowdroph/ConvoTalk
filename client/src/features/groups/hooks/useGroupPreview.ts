import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PublicGroupPreview } from "../../../types";
import { getErrorMessage } from "../../../utils/errors";
import { getPublicGroupPreview } from "../services/groupsApi";

function isAbortError(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "ERR_CANCELED"
    );
}

export function useGroupPreview(groupId: string | null) {
    const { t } = useTranslation("discover");
    const [preview, setPreview] = useState<PublicGroupPreview | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [retryToken, setRetryToken] = useState(0);

    useEffect(() => {
        if (!groupId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setPreview(null);
            setError(null);
            setLoading(false);
            return;
        }

        const controller = new AbortController();
        let cancelled = false;

        setPreview(null);
        setError(null);
        setLoading(true);

        getPublicGroupPreview(groupId, controller.signal)
            .then((data) => {
                if (cancelled) return;
                setPreview(data);
            })
            .catch((err: unknown) => {
                if (cancelled || isAbortError(err)) return;
                setError(getErrorMessage(err, t("groups.errors.preview")));
            })
            .finally(() => {
                if (cancelled) return;
                setLoading(false);
            });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [groupId, retryToken, t]);

    const retry = useCallback(() => {
        setRetryToken((value) => value + 1);
    }, []);

    return { preview, loading, error, retry };
}
