import { StrictMode } from "react";
import { describe, expect, it, beforeAll, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import FeaturesPage from "../../pages/FeaturesPage";
import HowItWorksPage from "../../pages/HowItWorksPage";
import ArchitecturePage from "../../pages/ArchitecturePage";
import SecurityPage from "../../pages/SecurityPage";

// LanguageSelector needs Auth/Toast/Language providers that are irrelevant here.
vi.mock("../../components/ui/LanguageSelector", () => ({
    default: () => null,
}));

beforeAll(() => {
    if (!("IntersectionObserver" in globalThis)) {
        // Reveal uses IntersectionObserver; jsdom does not implement it.
        Object.defineProperty(globalThis, "IntersectionObserver", {
            writable: true,
            value: class {
                observe() {}
                unobserve() {}
                disconnect() {}
                takeRecords() {
                    return [];
                }
                root = null;
                rootMargin = "";
                thresholds = [];
            },
        });
    }
});

function renderPage(node: React.ReactNode) {
    return render(
        <StrictMode>
            <HelmetProvider>
                <MemoryRouter initialEntries={["/features"]}>
                    {node}
                </MemoryRouter>
            </HelmetProvider>
        </StrictMode>,
    );
}

describe("product pages", () => {
    it("renders the Features page with a single h1", () => {
        renderPage(<FeaturesPage />);
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    });

    it("renders the How it works page with a single h1", () => {
        renderPage(<HowItWorksPage />);
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    });

    it("renders the Architecture page with a single h1", () => {
        renderPage(<ArchitecturePage />);
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    });

    it("renders the Security page with a single h1", () => {
        renderPage(<SecurityPage />);
        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    });
});