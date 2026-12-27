import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGesture } from "../../hooks/useGesture";

function touch(identifier = 1, clientX = 0, clientY = 0) {
    return { identifier, clientX, clientY };
}

function event(...touches: Array<{ identifier: number; clientX: number; clientY: number }>) {
    return {
        touches,
        preventDefault: vi.fn(),
    } as unknown as React.TouchEvent;
}

let rafCallbacks: Map<number, FrameRequestCallback>;
let nextRafId: number;

function flushRaf() {
    const callbacks = Array.from(rafCallbacks.values());
    rafCallbacks.clear();
    act(() => {
        callbacks.forEach((callback) => callback(0));
    });
}

beforeEach(() => {
    vi.useFakeTimers();
    rafCallbacks = new Map();
    nextRafId = 1;
    vi.stubGlobal(
        "requestAnimationFrame",
        vi.fn((callback: FrameRequestCallback) => {
            const id = nextRafId++;
            rafCallbacks.set(id, callback);
            return id;
        }),
    );
    vi.stubGlobal(
        "cancelAnimationFrame",
        vi.fn((id: number) => {
            rafCallbacks.delete(id);
        }),
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("useGesture", () => {
    it("dispara long press após o tempo configurado e cancela ao mover", () => {
        const onLongPress = vi.fn();
        const { result } = renderHook(() =>
            useGesture({ onLongPress, longPressMs: 300 }),
        );

        act(() => {
            result.current.handlers.onTouchStart(event(touch(1, 10, 10)));
        });
        vi.advanceTimersByTime(299);
        expect(onLongPress).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onLongPress).toHaveBeenCalledTimes(1);

        act(() => {
            result.current.handlers.onTouchCancel();
        });
        expect(onLongPress).toHaveBeenCalledTimes(1);

        act(() => {
            result.current.handlers.onTouchStart(event(touch(1, 10, 10)));
            result.current.handlers.onTouchMove(event(touch(1, 25, 12)));
        });
        vi.advanceTimersByTime(300);
        expect(onLongPress).toHaveBeenCalledTimes(1);
    });

    it("ignora gestos quando desabilitado ou com toque desconhecido", () => {
        const onLongPress = vi.fn();
        const onSwipeLeft = vi.fn();
        const { result } = renderHook(() =>
            useGesture({ onLongPress, onSwipeLeft, disabled: true }),
        );

        act(() => {
            result.current.handlers.onTouchStart(event(touch()));
            result.current.handlers.onTouchMove(event(touch(1, 100, 0)));
            result.current.handlers.onTouchEnd();
        });
        vi.advanceTimersByTime(1000);
        expect(onLongPress).not.toHaveBeenCalled();
        expect(onSwipeLeft).not.toHaveBeenCalled();

        const enabled = renderHook(() =>
            useGesture({ onSwipeLeft, onSwipeRight: vi.fn() }),
        );
        act(() => {
            enabled.result.current.handlers.onTouchMove(
                event(touch(1, 200, 0)),
            );
        });
        expect(enabled.result.current.offset).toBe(0);
        expect(enabled.result.current.dragging).toBe(false);
    });

    it("acompanha arrasto horizontal limitado e dispara swipe", () => {
        const onSwipeRight = vi.fn();
        const onSwipeLeft = vi.fn();
        const { result } = renderHook(() =>
            useGesture({
                onSwipeLeft,
                onSwipeRight,
                swipeThreshold: 60,
            }),
        );

        act(() => {
            result.current.handlers.onTouchStart(event(touch(1, 100, 100)));
            result.current.handlers.onTouchMove(event(touch(1, 300, 105)));
        });
        expect(result.current.dragging).toBe(true);
        expect(rafCallbacks.size).toBe(1);
        flushRaf();
        expect(result.current.offset).toBe(120);

        act(() => {
            result.current.handlers.onTouchEnd();
        });
        expect(onSwipeRight).toHaveBeenCalledTimes(1);
        expect(onSwipeLeft).not.toHaveBeenCalled();
        expect(result.current.offset).toBe(0);
        expect(result.current.dragging).toBe(false);

        act(() => {
            result.current.handlers.onTouchStart(event(touch(2, 200, 100)));
            result.current.handlers.onTouchMove(event(touch(2, 140, 102)));
        });
        expect(result.current.offset).toBe(0);
        flushRaf();
        expect(result.current.offset).toBe(-60);
        act(() => {
            result.current.handlers.onTouchEnd();
        });
        expect(onSwipeLeft).toHaveBeenCalledTimes(1);
    });

    it("não dispara swipe abaixo do limite nem após long press", () => {
        const onLongPress = vi.fn();
        const onSwipeLeft = vi.fn();
        const onSwipeRight = vi.fn();
        const { result } = renderHook(() =>
            useGesture({ onLongPress, onSwipeLeft, onSwipeRight, longPressMs: 100 }),
        );

        act(() => {
            result.current.handlers.onTouchStart(event(touch(1, 100, 100)));
            result.current.handlers.onTouchMove(event(touch(1, 130, 100)));
            result.current.handlers.onTouchEnd();
        });
        expect(onSwipeRight).not.toHaveBeenCalled();

        act(() => {
            result.current.handlers.onTouchStart(event(touch(1, 100, 100)));
        });
        vi.advanceTimersByTime(100);
        act(() => {
            result.current.handlers.onTouchMove(event(touch(1, 250, 100)));
            result.current.handlers.onTouchEnd();
        });
        expect(onSwipeRight).not.toHaveBeenCalled();
        expect(onSwipeLeft).not.toHaveBeenCalled();
    });

    it("limpa timer e animação pendentes ao desmontar", () => {
        const onLongPress = vi.fn();
        const { result, unmount } = renderHook(() =>
            useGesture({ onLongPress, longPressMs: 200 }),
        );

        act(() => {
            result.current.handlers.onTouchStart(event(touch(1, 10, 10)));
            result.current.handlers.onTouchMove(event(touch(1, 50, 10)));
        });
        expect(rafCallbacks.size).toBe(1);
        unmount();
        expect(cancelAnimationFrame).toHaveBeenCalled();
        vi.advanceTimersByTime(500);
        expect(onLongPress).not.toHaveBeenCalled();
    });
});
