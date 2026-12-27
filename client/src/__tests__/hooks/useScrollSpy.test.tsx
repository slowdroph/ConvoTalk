import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScrollSpy } from "../../hooks/useScrollSpy";

function mockTop(element: HTMLElement, top: number, onRead?: () => void) {
    vi.spyOn(element, "getBoundingClientRect").mockImplementation(() => {
        onRead?.();
        return {
            top,
            bottom: top + 100,
            left: 0,
            right: 100,
            width: 100,
            height: 100,
            x: 0,
            y: top,
            toJSON: () => ({}),
        } as DOMRect;
    });
}

function setScrollY(value: number) {
    Object.defineProperty(window, "scrollY", {
        configurable: true,
        writable: true,
        value,
    });
}

beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
        callback(0);
        return 1;
    });
    Object.defineProperty(document.documentElement, "scrollTop", {
        configurable: true,
        writable: true,
        value: 0,
    });
    setScrollY(0);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("useScrollSpy", () => {
    it("detecta seção ativa conforme posição dos elementos", () => {
        const recursos = document.createElement("section");
        const seguranca = document.createElement("section");
        recursos.id = "recursos";
        seguranca.id = "seguranca";
        document.body.append(recursos, seguranca);
        mockTop(recursos, 200);
        mockTop(seguranca, 300);

        setScrollY(50);
        const { result } = renderHook(() => useScrollSpy());
        expect(result.current.activeSection).toBe("");
        expect(result.current.scrolled).toBe(true);
        expect(result.current.showBackToTop).toBe(false);

        setScrollY(500);
        mockTop(recursos, -100);
        mockTop(seguranca, 50);
        act(() => {
            window.dispatchEvent(new Event("scroll"));
        });
        expect(result.current.activeSection).toBe("seguranca");
        expect(result.current.scrolled).toBe(true);
        expect(result.current.showBackToTop).toBe(true);
        expect(result.current.scrollYRef.current).toBe(500);

        setScrollY(10);
        act(() => {
            window.dispatchEvent(new Event("scroll"));
        });
        expect(result.current.scrolled).toBe(false);
        expect(result.current.showBackToTop).toBe(false);
    });

    it("remove listener e ignora frames já agendados", () => {
        const callbacks: FrameRequestCallback[] = [];
        vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
            callbacks.push(callback);
            return callbacks.length;
        });
        const removeSpy = vi.spyOn(window, "removeEventListener");
        const { unmount } = renderHook(() => useScrollSpy());
        expect(callbacks).toHaveLength(1);

        window.dispatchEvent(new Event("scroll"));
        window.dispatchEvent(new Event("scroll"));
        expect(callbacks).toHaveLength(1);

        callbacks.shift()?.(0);
        window.dispatchEvent(new Event("scroll"));
        expect(callbacks).toHaveLength(1);

        unmount();
        expect(removeSpy).toHaveBeenCalledWith("scroll", expect.any(Function));
    });
});
