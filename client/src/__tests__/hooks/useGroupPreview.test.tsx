import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGroupPreview } from "../../features/groups/hooks/useGroupPreview";
import i18n from "../../i18n";
import type { PublicGroupPreview } from "../../types";

const { getPublicGroupPreviewMock } = vi.hoisted(() => ({
    getPublicGroupPreviewMock: vi.fn(),
}));

vi.mock("../../features/groups/services/groupsApi", () => ({
    getPublicGroupPreview: getPublicGroupPreviewMock,
}));

const preview = {
    _id: "g1",
    name: "Grupo",
    isMember: false,
    onlineCount: 2,
    members: [],
} as unknown as PublicGroupPreview;

beforeEach(() => {
    vi.clearAllMocks();
});

describe("useGroupPreview", () => {
    it("ignora id nulo e carrega preview com sinal de aborto", async () => {
        const { result, rerender } = renderHook(
            ({ id }: { id: string | null }) => useGroupPreview(id),
            { initialProps: { id: null as string | null } },
        );
        expect(getPublicGroupPreviewMock).not.toHaveBeenCalled();
        expect(result.current.loading).toBe(false);
        expect(result.current.preview).toBeNull();

        let resolvePreview: ((value: PublicGroupPreview) => void) | undefined;
        getPublicGroupPreviewMock.mockReturnValueOnce(
            new Promise((resolve) => {
                resolvePreview = resolve;
            }),
        );
        rerender({ id: "g1" });
        expect(result.current.loading).toBe(true);
        expect(getPublicGroupPreviewMock).toHaveBeenCalledWith(
            "g1",
            expect.any(AbortSignal),
        );

        await act(async () => {
            resolvePreview?.(preview);
        });
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.preview).toEqual(preview);
        expect(result.current.error).toBeNull();

        rerender({ id: null });
        await waitFor(() => expect(result.current.preview).toBeNull());
        expect(result.current.loading).toBe(false);
    });

    it("ignora cancelamento, exibe erro e recarrega no retry", async () => {
        getPublicGroupPreviewMock.mockRejectedValueOnce({
            code: "ERR_CANCELED",
        });
        const { result, rerender } = renderHook(
            ({ id }: { id: string | null }) => useGroupPreview(id),
            { initialProps: { id: "g1" as string | null } },
        );
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBeNull();
        expect(result.current.preview).toBeNull();

        getPublicGroupPreviewMock.mockRejectedValueOnce({
            response: {
                data: { error: { code: "ERRO", message: "Falhou" } },
            },
        });
        rerender({ id: "g2" });
        await waitFor(() => expect(result.current.error).toBe("Falhou"));
        expect(result.current.loading).toBe(false);

        getPublicGroupPreviewMock.mockResolvedValueOnce(preview);
        act(() => {
            result.current.retry();
        });
        await waitFor(() => expect(result.current.preview).toEqual(preview));
        expect(result.current.error).toBeNull();
        expect(getPublicGroupPreviewMock).toHaveBeenLastCalledWith(
            "g2",
            expect.any(AbortSignal),
        );
    });

    it("usa fallback traduzido para erro sem mensagem", async () => {
        getPublicGroupPreviewMock.mockRejectedValueOnce(null);
        const { result } = renderHook(() => useGroupPreview("g3"));
        await waitFor(() =>
            expect(result.current.error).toBe(
                i18n.t("discover:groups.errors.preview"),
            ),
        );
    });
});
