import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const scrollPositions = new Map<string, number>();

export default function ScrollToTop() {
    const location = useLocation();
    const navigationType = useNavigationType();
    const key = `${location.pathname}${location.search}${location.hash}`;
    const isFirstRender = useRef(true);

    useLayoutEffect(() => {
        if (history.scrollRestoration !== "manual") {
            history.scrollRestoration = "manual";
        }
    }, []);

    useLayoutEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        if (navigationType === "POP") {
            window.scrollTo({
                top: scrollPositions.get(key) ?? 0,
                left: 0,
                behavior: "auto",
            });
            return;
        }

        // Same-page anchors are handled natively; do not override them.
        if (!location.hash) {
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
        }
    }, [key, navigationType, location.hash]);

    useEffect(() => {
        if (navigationType === "POP") return;
        if (location.hash) return;

        // The browser can restore the target entry's scroll position after the
        // layout effect; re-apply the top once it settles.
        const frame = window.requestAnimationFrame(() => {
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
        });
        const timer = window.setTimeout(() => {
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
        }, 0);

        return () => {
            window.cancelAnimationFrame(frame);
            window.clearTimeout(timer);
        };
    }, [key, navigationType, location.hash]);

    useEffect(() => {
        const update = () => {
            scrollPositions.set(key, window.scrollY);
        };

        update();
        const interval = window.setInterval(update, 250);
        window.addEventListener("scroll", update, { passive: true });

        return () => {
            window.removeEventListener("scroll", update);
            window.clearInterval(interval);
        };
    }, [key]);

    return null;
}
