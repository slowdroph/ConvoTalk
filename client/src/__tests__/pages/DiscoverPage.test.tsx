import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DiscoverPage from "../../pages/DiscoverPage";

const { useDiscoverMock, usePageTitleMock, useSocketMock, useToastMock } =
    vi.hoisted(() => ({
        useDiscoverMock: vi.fn(),
        usePageTitleMock: vi.fn(),
        useSocketMock: vi.fn(),
        useToastMock: vi.fn(),
    }));

vi.mock("../../features/discover/hooks/useDiscover", () => ({
    useDiscover: useDiscoverMock,
}));

vi.mock("../../hooks/usePageTitle", () => ({
    usePageTitle: usePageTitleMock,
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: useSocketMock,
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: useToastMock }),
}));

vi.mock("../../features/discover/components/DiscoverFilters", () => ({
    default: () => null,
}));

vi.mock("../../features/discover/components/DiscoverFiltersSheet", () => ({
    default: () => null,
}));

function renderPage(initialEntry = "/discover") {
    return render(
        <MemoryRouter initialEntries={[initialEntry]}>
            <DiscoverPage />
        </MemoryRouter>,
    );
}

describe("DiscoverPage", () => {
    beforeEach(() => {
        useDiscoverMock.mockReset();
        usePageTitleMock.mockReset();
        useSocketMock.mockReset();
        useToastMock.mockReset();
        useSocketMock.mockReturnValue({ onlineUsers: [] });
        useDiscoverMock.mockReturnValue({
            users: [],
            mode: "suggested",
            loading: false,
            loadingMore: false,
            error: null,
            hasMore: false,
            loadMore: vi.fn(),
            retry: vi.fn(),
            retryLoadMore: vi.fn(),
        });
    });

    it("define título e h1 de pessoas distintos de grupos", () => {
        renderPage();

        expect(usePageTitleMock).toHaveBeenCalledWith("Descobrir pessoas");
        expect(
            screen.getByRole("heading", { level: 1, name: "Descobrir pessoas" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { level: 1, name: "Descobrir pessoas" }),
        ).not.toHaveTextContent("Descobrir grupos");
    });

    it("vazio sem filtros oferece apenas Explorar grupos", () => {
        renderPage();

        expect(
            screen.getByRole("link", { name: "Explorar grupos" }),
        ).toHaveAttribute("href", "/discover/groups");
        expect(
            screen.queryByRole("button", { name: "Limpar filtros" }),
        ).not.toBeInTheDocument();
    });

    it("vazio com filtros oferece apenas Limpar filtros", () => {
        useDiscoverMock.mockReturnValue({
            users: [],
            mode: "results",
            loading: false,
            loadingMore: false,
            error: null,
            hasMore: false,
            loadMore: vi.fn(),
            retry: vi.fn(),
            retryLoadMore: vi.fn(),
        });
        renderPage("/discover?country=BR");

        expect(
            screen.getByRole("button", { name: "Limpar filtros" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Explorar grupos" }),
        ).not.toBeInTheDocument();
    });
});
