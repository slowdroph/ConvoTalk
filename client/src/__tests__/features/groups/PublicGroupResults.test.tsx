import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import PublicGroupResults from "../../../features/groups/components/PublicGroupResults";

function renderResults(
    overrides: Partial<ComponentProps<typeof PublicGroupResults>> = {},
) {
    const props: ComponentProps<typeof PublicGroupResults> = {
        groups: [],
        mode: "results",
        loading: false,
        loadingMore: false,
        error: null,
        hasMore: false,
        hasFilters: false,
        sort: "active",
        joiningId: null,
        onSortChange: vi.fn(),
        onPreview: vi.fn(),
        onJoin: vi.fn(),
        onLoadMore: vi.fn(),
        onRetry: vi.fn(),
        onRetryMore: vi.fn(),
        onClearFilters: vi.fn(),
        onCreateGroup: vi.fn(),
        ...overrides,
    };
    render(
        <MemoryRouter>
            <PublicGroupResults {...props} />
        </MemoryRouter>,
    );
    return props;
}

describe("PublicGroupResults empty states", () => {
    it("mantém o carregamento sem CTAs de vazio", () => {
        renderResults({ loading: true });

        expect(
            screen.getByRole("status", { name: "Carregando grupos..." }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("mantém apenas Retry em erro sem dados", () => {
        const props = renderResults({ error: "Falha ao carregar grupos" });

        expect(screen.getByText("Falha ao carregar grupos")).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Criar grupo" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Descobrir pessoas" }),
        ).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
        expect(props.onRetry).toHaveBeenCalledOnce();
    });

    it("mostra somente Limpar filtros quando há filtros", () => {
        const props = renderResults({ hasFilters: true });

        const clear = screen.getByRole("button", { name: "Limpar filtros" });
        expect(
            screen.queryByRole("button", { name: "Criar grupo" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Descobrir pessoas" }),
        ).not.toBeInTheDocument();
        fireEvent.click(clear);
        expect(props.onClearFilters).toHaveBeenCalledOnce();
    });

    it("mostra Criar grupo e Descobrir pessoas sem filtros", () => {
        const props = renderResults({ hasFilters: false });

        const create = screen.getByRole("button", { name: "Criar grupo" });
        const people = screen.getByRole("link", {
            name: "Descobrir pessoas",
        });
        expect(create).toHaveClass("bg-primary");
        expect(people).toHaveAttribute("href", "/discover");
        expect(
            screen.queryByRole("button", { name: "Limpar filtros" }),
        ).not.toBeInTheDocument();

        fireEvent.click(create);
        expect(props.onCreateGroup).toHaveBeenCalledOnce();
    });

    it("mostra Criar grupo e Descobrir pessoas no vazio sugerido", () => {
        renderResults({ mode: "suggested", hasFilters: false });

        expect(
            screen.getByRole("button", { name: "Criar grupo" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Descobrir pessoas" }),
        ).toHaveAttribute("href", "/discover");
    });
});
