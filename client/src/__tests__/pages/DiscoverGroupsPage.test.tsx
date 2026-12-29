import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import {
    MemoryRouter,
    Route,
    Routes,
    useLocation,
    useParams,
} from "react-router-dom";
import DiscoverGroupsPage from "../../pages/DiscoverGroupsPage";

const {
    usePublicGroupsMock,
    loadRoomsMock,
    usePageTitleMock,
    useToastMock,
} = vi.hoisted(() => ({
    usePublicGroupsMock: vi.fn(),
    loadRoomsMock: vi.fn(),
    usePageTitleMock: vi.fn(),
    useToastMock: vi.fn(),
}));

vi.mock("../../features/groups/hooks/usePublicGroups", () => ({
    usePublicGroups: usePublicGroupsMock,
}));

vi.mock("../../hooks/useRooms", () => ({
    useRooms: () => ({ loadRooms: loadRoomsMock }),
}));

vi.mock("../../hooks/usePageTitle", () => ({
    usePageTitle: usePageTitleMock,
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: useToastMock }),
}));

vi.mock("../../features/groups/components/CreateGroupDialog", () => ({
    default: ({
        isOpen,
        onClose,
        onCreated,
    }: {
        isOpen: boolean;
        onClose: () => void;
        onCreated: (roomId: string) => void;
    }) =>
        isOpen ? (
            <div role="dialog" aria-label="Criar grupo">
                <button type="button" onClick={onClose}>
                    close-dialog
                </button>
                <button type="button" onClick={() => onCreated("room-9")}>
                    created-dialog
                </button>
            </div>
        ) : null,
}));

vi.mock("../../features/groups/components/GroupPreviewDialog", () => ({
    default: () => null,
}));

function groupsState(overrides: Record<string, unknown> = {}) {
    return {
        groups: [],
        mode: "suggested",
        loading: false,
        loadingMore: false,
        error: null,
        hasMore: false,
        loadMore: vi.fn(),
        retry: vi.fn(),
        retryLoadMore: vi.fn(),
        ...overrides,
    };
}

function LocationProbe() {
    const location = useLocation();
    return (
        <span data-testid="location">
            {location.pathname}
            {location.search}
        </span>
    );
}

function ChatRouteProbe() {
    const { roomId } = useParams();
    return <p>Chat {roomId}</p>;
}

function renderPage(initialEntry = "/discover/groups") {
    return render(
        <MemoryRouter initialEntries={[initialEntry]}>
            <LocationProbe />
            <Routes>
                <Route path="/discover/groups" element={<DiscoverGroupsPage />} />
                <Route path="/discover" element={<p>Pessoas</p>} />
                <Route path="/chat/:roomId" element={<ChatRouteProbe />} />
            </Routes>
        </MemoryRouter>,
    );
}

describe("DiscoverGroupsPage", () => {
    beforeEach(() => {
        usePublicGroupsMock.mockReset();
        loadRoomsMock.mockReset();
        usePageTitleMock.mockReset();
        useToastMock.mockReset();
        usePublicGroupsMock.mockReturnValue(groupsState());
        loadRoomsMock.mockResolvedValue(undefined);
    });

    it("define título e h1 distintos para grupos", () => {
        renderPage();

        expect(usePageTitleMock).toHaveBeenCalledWith("Descobrir grupos");
        expect(
            screen.getByRole("heading", { level: 1, name: "Descobrir grupos" }),
        ).toBeInTheDocument();
    });

    it("abre e fecha o diálogo de criação pelo CTA sem filtros", () => {
        renderPage();

        expect(
            screen.queryByRole("link", { name: "Limpar filtros" }),
        ).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Criar grupo" }));
        expect(
            screen.getByRole("dialog", { name: "Criar grupo" }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "close-dialog" }));
        expect(
            screen.queryByRole("dialog", { name: "Criar grupo" }),
        ).not.toBeInTheDocument();
    });

    it("mostra somente Limpar filtros quando há filtros", () => {
        renderPage("/discover/groups?interests=programming");

        expect(
            screen.queryByRole("button", { name: "Criar grupo" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Descobrir pessoas" }),
        ).not.toBeInTheDocument();

        fireEvent.click(
            within(screen.getByRole("status")).getByRole("button", {
                name: "Limpar filtros",
            }),
        );
        expect(screen.getByTestId("location")).toHaveTextContent(
            /^\/discover\/groups$/,
        );
        expect(
            screen.getByRole("button", { name: "Criar grupo" }),
        ).toBeInTheDocument();
    });

    it("aguarda loadRooms antes de navegar para o chat", async () => {
        let resolveRooms!: () => void;
        loadRoomsMock.mockReturnValue(
            new Promise<void>((resolve) => {
                resolveRooms = resolve;
            }),
        );
        renderPage();

        fireEvent.click(screen.getByRole("button", { name: "Criar grupo" }));
        fireEvent.click(screen.getByRole("button", { name: "created-dialog" }));

        expect(loadRoomsMock).toHaveBeenCalledOnce();
        expect(screen.getByTestId("location")).toHaveTextContent(
            /^\/discover\/groups$/,
        );
        expect(screen.queryByText("Chat room-9")).not.toBeInTheDocument();

        resolveRooms();
        expect(await screen.findByText("Chat room-9")).toBeInTheDocument();
        expect(screen.getByTestId("location")).toHaveTextContent("/chat/room-9");
    });

    it("navega mesmo quando a atualização das salas falha", async () => {
        loadRoomsMock.mockRejectedValue(new Error("offline"));
        renderPage();

        fireEvent.click(screen.getByRole("button", { name: "Criar grupo" }));
        fireEvent.click(screen.getByRole("button", { name: "created-dialog" }));

        expect(await screen.findByText("Chat room-9")).toBeInTheDocument();
        expect(screen.getByTestId("location")).toHaveTextContent("/chat/room-9");
        expect(useToastMock).not.toHaveBeenCalled();
    });

    it("não navega ao apenas fechar o diálogo", async () => {
        renderPage();

        fireEvent.click(screen.getByRole("button", { name: "Criar grupo" }));
        fireEvent.click(screen.getByRole("button", { name: "close-dialog" }));

        await waitFor(() =>
            expect(
                screen.queryByRole("dialog", { name: "Criar grupo" }),
            ).not.toBeInTheDocument(),
        );
        expect(loadRoomsMock).not.toHaveBeenCalled();
        expect(screen.getByTestId("location")).toHaveTextContent(
            /^\/discover\/groups$/,
        );
    });
});
