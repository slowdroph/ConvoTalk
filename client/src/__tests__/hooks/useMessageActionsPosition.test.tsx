import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMessageActionsPosition } from "../../hooks/useMessageActionsPosition";

function rect(top: number, left: number, width: number): DOMRect {
    return {
        top,
        left,
        width,
        height: 40,
        bottom: top + 40,
        right: left + width,
        x: left,
        y: top,
        toJSON: () => ({}),
    } as DOMRect;
}

let rafCallbacks: Map<number, FrameRequestCallback>;
let nextRaf: number;

function flushRaf() {
    const callbacks = Array.from(rafCallbacks.values());
    rafCallbacks.clear();
    act(() => {
        callbacks.forEach((callback) => callback(0));
    });
}

beforeEach(() => {
    rafCallbacks = new Map();
    nextRaf = 1;
    vi.stubGlobal(
        "requestAnimationFrame",
        vi.fn((callback: FrameRequestCallback) => {
            const id = nextRaf++;
            rafCallbacks.set(id, callback);
            return id;
        }),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("useMessageActionsPosition", () => {
    it("calcula posição a partir da bolha quando aberto", () => {
        const bubble = document.createElement("div");
        const getRect = vi
            .spyOn(bubble, "getBoundingClientRect")
            .mockReturnValue(rect(100, 20, 200));
        const bubbleRef = { current: bubble };

        const { result, rerender } = renderHook(
            ({ open }: { open: boolean }) =>
                useMessageActionsPosition(bubbleRef, open),
            { initialProps: { open: false } },
        );
        expect(result.current).toBeNull();
        expect(getRect).not.toHaveBeenCalled();

        rerender({ open: true });
        expect(result.current).toEqual({ top: 148, left: 120, width: 200 });

        getRect.mockReturnValue(rect(40, 10, 80));
        act(() => {
            window.dispatchEvent(new Event("scroll"));
        });
        expect(rafCallbacks.size).toBe(1);
        flushRaf();
        expect(result.current).toEqual({ top: 88, left: 50, width: 80 });

        act(() => {
            window.dispatchEvent(new Event("resize"));
        });
        expect(rafCallbacks.size).toBe(1);
        flushRaf();
        expect(result.current).toEqual({ top: 88, left: 50, width: 80 });

        rerender({ open: false });
        expect(result.current).toBeNull();
    });

    it("retorna null se a referência não possuir elemento", () => {
        const bubbleRef = { current: null };
        const { result } = renderHook(() =>
            useMessageActionsPosition(bubbleRef, true),
        );
        expect(result.current).toBeNull();
    });

    it("cancela frame pendente ao fechar ou desmontar", () => {
        const bubble = document.createElement("div");
        vi.spyOn(bubble, "getBoundingClientRect").mockReturnValue(
            rect(0, 0, 100),
        );
        const bubbleRef = { current: bubble };
        const { unmount } = renderHook(() =>
            useMessageActionsPosition(bubbleRef, true),
        );

        act(() => {
            window.dispatchEvent(new Event("scroll"));
            window.dispatchEvent(new Event("resize"));
        });
        expect(cancelAnimationFrame).toHaveBeenCalled();
        unmount();
        expect(cancelAnimationFrame).toHaveBeenCalledTimes(2);
    });
});
