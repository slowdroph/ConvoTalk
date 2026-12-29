import { useState } from "react";
import { useTranslation } from "react-i18next";
import DeleteAccountModal from "../../components/Settings/DeleteAccountModal";

export default function DangerZoneSection() {
    const { t } = useTranslation("settings");
    const [showDeleteModal, setShowDeleteModal] = useState(false);

    return (
        <>
            <p className="max-w-2xl text-xs leading-relaxed text-on-surface sm:text-sm">
                {t("dangerZone.explanation")}
            </p>
            <div className="pt-2">
                <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-danger-border bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger transition-shadow duration-150 hover:border-danger-border hover:bg-danger hover:text-on-danger"
                >
                    {t("dangerZone.deleteAccount")}
                </button>
            </div>
            <DeleteAccountModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
            />
        </>
    );
}
