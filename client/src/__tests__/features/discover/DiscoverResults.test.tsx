import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import DiscoverResults from "../../../features/discover/components/DiscoverResults";

function renderResults(
    overrides: Partial<ComponentProps<typeof DiscoverResults>> = {},
) {
    const props: ComponentProps<typeof DiscoverResults> = {
        users: [],
        mode: "results",
        loading: false,
        loadingMore: false,
        error: null,
        hasMore: false,
        hasFilters: false,
        sort: "active",
        onlineIds: new Set<string>(),
        busyId: null,
        friendshipOverrides: {},
        onFriendshipChange: vi.fn(),
        onSortChange: vi.fn(),
        onStartConversation: vi.fn(),
        onLoadMore: vi.fn(),
        onRetry: vi.fn(),
        onRetryMore: vi.fn(),
        onClearFilters: vi.fn(),
        ...overrides,
    };
    render(
        <MemoryRouter>
            <DiscoverResults {...props} />
        </MemoryRouter>,
    );
    return props;
}

describe("DiscoverResults empty states", () => {
    it("mantém o carregamento sem ações de vazio", () => {
        renderResults({ loading: true });

        expect(
            screen.getByRole("status", { name: "Carregando pessoas..." }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("mantém apenas Retry em erro sem dados", () => {
        const props = renderResults({ error: "Falha ao carregar" });

        expect(screen.getByText("Falha ao carregar")).toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Explorar grupos" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Limpar filtros" }),
        ).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
        expect(props.onRetry).toHaveBeenCalledOnce();
    });

    it("mostra somente Limpar filtros quando há filtros", () => {
        const props = renderResults({ hasFilters: true });

        const clear = screen.getByRole("button", { name: "Limpar filtros" });
        expect(
            screen.queryByRole("link", { name: "Explorar grupos" }),
        ).not.toBeInTheDocument();
        fireEvent.click(clear);
        expect(props.onClearFilters).toHaveBeenCalledOnce();
    });

    it("mostra somente Explorar grupos sem filtros", () => {
        renderResults({ hasFilters: false });

        const link = screen.getByRole("link", { name: "Explorar grupos" });
        expect(link).toHaveAttribute("href", "/discover/groups");
        expect(
            screen.queryByRole("button", { name: "Limpar filtros" }),
        ).not.toBeInTheDocument();
        expect(screen.queryAllByRole("link")).toHaveLength(1);
    });

    it("mostra Explorar grupos no vazio sugerido sem filtros", () => {
        renderResults({ mode: "suggested", hasFilters: false });

        expect(
            screen.getByRole("link", { name: "Explorar grupos" }),
        ).toHaveAttribute("href", "/discover/groups");
        expect(
            screen.queryByRole("button", { name: "Limpar filtros" }),
        ).not.toBeInTheDocument();
    });
});
