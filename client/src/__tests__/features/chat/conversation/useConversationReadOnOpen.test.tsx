import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import { useConversationReadOnOpen } from "../../../../features/chat/conversation/useConversationReadOnOpen";
import type { ConversationMutationResult } from "../../../../features/chat/conversation/types";

function Harness({
    roomId,
    requestRoomRead,
    onError,
}: {
    roomId: string | null;
    requestRoomRead: (roomId: string) => Promise<ConversationMutationResult>;
    onError?: () => void;
}) {
    useConversationReadOnOpen({ roomId, requestRoomRead, onError });
    return null;
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

describe("useConversationReadOnOpen", () => {
    it("solicita leitura uma vez por ativação e reage a troca de sala", () => {
        const request = vi
            .fn<(roomId: string) => Promise<ConversationMutationResult>>()
            .mockResolvedValue({ ok: true });

        const { rerender, unmount } = render(
            <Harness roomId="a" requestRoomRead={request} />,
        );
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith("a");

        rerender(<Harness roomId="a" requestRoomRead={request} />);
        rerender(
            <Harness
                roomId="a"
                requestRoomRead={(roomId) => request(roomId)}
            />,
        );
        expect(request).toHaveBeenCalledTimes(1);

        rerender(<Harness roomId="b" requestRoomRead={request} />);
        expect(request).toHaveBeenCalledTimes(2);
        expect(request).toHaveBeenLastCalledWith("b");

        rerender(<Harness roomId="a" requestRoomRead={request} />);
        expect(request).toHaveBeenCalledTimes(3);
        expect(request).toHaveBeenLastCalledWith("a");

        unmount();
        render(<Harness roomId="a" requestRoomRead={request} />);
        expect(request).toHaveBeenCalledTimes(4);
    });

    it("não duplica a requisição no StrictMode", () => {
        const request = vi
            .fn<(roomId: string) => Promise<ConversationMutationResult>>()
            .mockResolvedValue({ ok: true });

        render(
            <StrictMode>
                <Harness roomId="a" requestRoomRead={request} />
            </StrictMode>,
        );

        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith("a");
    });

    it("não solicita leitura para rota nula e cria nova ativação ao voltar", () => {
        const request = vi
            .fn<(roomId: string) => Promise<ConversationMutationResult>>()
            .mockResolvedValue({ ok: true });

        const { rerender } = render(
            <Harness roomId={null} requestRoomRead={request} />,
        );
        expect(request).not.toHaveBeenCalled();

        rerender(<Harness roomId="a" requestRoomRead={request} />);
        expect(request).toHaveBeenCalledTimes(1);

        rerender(<Harness roomId={null} requestRoomRead={request} />);
        rerender(<Harness roomId="a" requestRoomRead={request} />);
        expect(request).toHaveBeenCalledTimes(2);
    });

    it("não repete falha na mesma ativação e permite tentar em ativação posterior", async () => {
        const onError = vi.fn();
        const request = vi
            .fn<(roomId: string) => Promise<ConversationMutationResult>>()
            .mockRejectedValueOnce(new Error("falha"))
            .mockResolvedValue({ ok: true });

        const { rerender } = render(
            <Harness roomId="a" requestRoomRead={request} onError={onError} />,
        );
        await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
        expect(request).toHaveBeenCalledTimes(1);

        rerender(
            <Harness roomId="a" requestRoomRead={request} onError={onError} />,
        );
        await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
        expect(onError).toHaveBeenCalledTimes(1);

        rerender(
            <Harness roomId="b" requestRoomRead={request} onError={onError} />,
        );
        rerender(
            <Harness roomId="a" requestRoomRead={request} onError={onError} />,
        );

        await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
        expect(request.mock.calls.map(([roomId]) => roomId)).toEqual([
            "a",
            "b",
            "a",
        ]);
        expect(onError).toHaveBeenCalledTimes(1);
    });

    it("trata resultado ok:false como falha e cancelled sem aviso", async () => {
        const onError = vi.fn();
        const request = vi
            .fn<(roomId: string) => Promise<ConversationMutationResult>>()
            .mockResolvedValueOnce({ ok: false, cancelled: true })
            .mockResolvedValueOnce({ ok: false });

        const { rerender } = render(
            <Harness roomId="a" requestRoomRead={request} onError={onError} />,
        );
        await act(async () => {
            await Promise.resolve();
        });
        expect(onError).not.toHaveBeenCalled();

        rerender(
            <Harness roomId="b" requestRoomRead={request} onError={onError} />,
        );
        await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
        expect(request).toHaveBeenCalledTimes(2);
    });

    it("não mostra erro de ativação abandonada ou componente desmontado", async () => {
        const onError = vi.fn();
        const first = deferred<ConversationMutationResult>();
        const request = vi
            .fn<(roomId: string) => Promise<ConversationMutationResult>>()
            .mockReturnValueOnce(first.promise)
            .mockResolvedValue({ ok: true });

        const { rerender, unmount } = render(
            <Harness roomId="a" requestRoomRead={request} onError={onError} />,
        );
        rerender(
            <Harness roomId="b" requestRoomRead={request} onError={onError} />,
        );

        await act(async () => {
            first.reject(new Error("antiga"));
            await Promise.resolve();
        });
        expect(onError).not.toHaveBeenCalled();

        const pending = deferred<ConversationMutationResult>();
        request.mockReturnValueOnce(pending.promise);
        rerender(
            <Harness roomId="c" requestRoomRead={request} onError={onError} />,
        );
        unmount();
        await act(async () => {
            pending.reject(new Error("desmontada"));
            await Promise.resolve();
        });
        expect(onError).not.toHaveBeenCalled();
    });
});
