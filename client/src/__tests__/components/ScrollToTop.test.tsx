import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import ScrollToTop from "../../components/ScrollToTop";

function NavigationButtons() {
    const navigate = useNavigate();
    return (
        <>
            <button type="button" onClick={() => navigate("/b")}>
                go-b
            </button>
            <button type="button" onClick={() => navigate("/a#other")}>
                hash-other
            </button>
        </>
    );
}

function renderApp(initialEntry: string) {
    return render(
        <MemoryRouter initialEntries={[initialEntry]}>
            <ScrollToTop />
            <NavigationButtons />
            <Routes>
                <Route path="/a" element={<div>page-a</div>} />
                <Route path="/b" element={<div>page-b</div>} />
            </Routes>
        </MemoryRouter>,
    );
}

describe("ScrollToTop", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("scrolls to the top on a new pathname without a hash", async () => {
        const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
        renderApp("/a");
        scrollTo.mockClear();

        fireEvent.click(screen.getByRole("button", { name: "go-b" }));

        await waitFor(() => expect(screen.getByText("page-b")).toBeInTheDocument());
        expect(scrollTo).toHaveBeenCalledWith({
            top: 0,
            left: 0,
            behavior: "auto",
        });
    });

    it("does not intercept hash-only navigation", async () => {
        const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
        renderApp("/a");
        scrollTo.mockClear();

        fireEvent.click(screen.getByRole("button", { name: "hash-other" }));

        await waitFor(() => expect(screen.getByText("page-a")).toBeInTheDocument());
        expect(scrollTo).not.toHaveBeenCalled();
    });
});
