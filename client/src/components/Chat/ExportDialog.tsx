import { useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../services/api";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";

interface ExportDialogProps {
    isOpen: boolean;
    roomId: string;
    roomName: string;
    onClose: () => void;
}

function getFilenameFromDisposition(
    disposition: string | undefined,
): string | null {
    if (!disposition) return null;
    const match = disposition.match(/filename="?([^";]+)"?/);
    return match ? match[1] : null;
}

export default function ExportDialog({
    isOpen,
    roomId,
    roomName,
    onClose,
}: ExportDialogProps) {
    const { t } = useTranslation("chat");
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleExport = async () => {
        setExporting(true);
        setError(null);
        try {
            const response = await api.get(`/messages/${roomId}/export`, {
                responseType: "blob",
            });
            const filename =
                getFilenameFromDisposition(
                    response.headers["content-disposition"],
                ) || `${roomName || t("export.fileFallback")}.pdf`;

            const url = URL.createObjectURL(response.data);
            const link = document.createElement("a");
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            onClose();
        } catch {
            setError(t("export.error"));
        } finally {
            setExporting(false);
        }
    };

    return (
        <Dialog
            open={isOpen}
            title={t("export.title")}
            description={t("export.description")}
            onClose={() => {
                if (!exporting) onClose();
            }}
            icon={
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
                    />
                </svg>
            }
            footer={
                <>
                    <Button
                        variant="ghost"
                        className="whitespace-nowrap"
                        onClick={onClose}
                        disabled={exporting}
                    >
                        {t("export.cancel")}
                    </Button>
                    <Button
                        variant="primary"
                        className="gap-2 whitespace-nowrap"
                        onClick={handleExport}
                        disabled={exporting}
                    >
                        {exporting && (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        )}
                        {exporting ? t("export.exporting") : t("export.export")}
                    </Button>
                </>
            }
        >
            {error && (
                <p
                    role="alert"
                    className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400"
                >
                    {error}
                </p>
            )}
        </Dialog>
    );
}
