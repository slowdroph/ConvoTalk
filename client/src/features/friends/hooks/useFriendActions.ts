import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "../../../contexts/ToastContext";
import { getErrorMessage } from "../../../utils/errors";

export function useFriendActions(onChanged?: () => void) {
    const { showToast } = useToast();
    const { t } = useTranslation("friends");
    const [busyId, setBusyId] = useState<string | null>(null);

    const run = useCallback(
        async (
            id: string,
            action: () => Promise<unknown>,
            successKey: string,
        ): Promise<boolean> => {
            setBusyId(id);
            try {
                await action();
                showToast({ type: "success", message: t(successKey) });
                onChanged?.();
                return true;
            } catch (err) {
                showToast({
                    type: "error",
                    message: getErrorMessage(err, t("errors.action")),
                });
                return false;
            } finally {
                setBusyId(null);
            }
        },
        [onChanged, showToast, t],
    );

    return { busyId, run };
}