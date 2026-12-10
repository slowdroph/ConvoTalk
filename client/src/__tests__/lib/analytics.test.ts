import { describe, expect, it } from "vitest";
import { trackPublicPageView } from "../../services/analytics";

describe("trackPublicPageView", () => {
    it("does not load the Google tag when the user opted out", () => {
        localStorage.setItem("convotalk:do-not-sell-share", "1");
        trackPublicPageView("/privacy");
        expect(
            document.querySelector(
                'script[src*="googletagmanager.com/gtag/js"]',
            ),
        ).toBeNull();
        expect(window.gtag).toBeUndefined();
    });
});
