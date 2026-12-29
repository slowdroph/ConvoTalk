import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    act,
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
    useNavigate,
} from "react-router-dom";
import FriendsPage from "../../pages/FriendsPage";
import { FriendsProvider } from "../../providers/FriendsProvider";
import {
    acceptFriendRequest,
    getFriendRequests,
    getFriends,
} from "../../services/friends";
import { createDirectRoom } from "../../services/rooms";
import type { FriendList, FriendRequestList } from "../../types";

const { showToastMock } = vi.hoisted(() => ({ showToastMock: vi.fn() }));

const socketMock = vi.hoisted(() => {
    type Handler = (payload?: unknown) => void;
    const handlers = new Map<string, Handler>();
    const presence = { onlineUsers: [] as { userId: string; name: string }[] };
    return {
        handlers,
        presence,
        socket: {
            on: (event: string, handler: Handler) => {
                handlers.set(event, handler);
            },
            off: (event: string) => {
                handlers.delete(event);
            },
        },
    };
});

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({
        socket: socketMock.socket,
        onlineUsers: socketMock.presence.onlineUsers,
    }),
}));

vi.mock("../../services/rooms", () => ({ createDirectRoom: vi.fn() }));

vi.mock("../../services/friends", () => ({
    getFriends: vi.fn(),
    getFriendRequests: vi.fn(),
    acceptFriendRequest: vi.fn(),
    rejectFriendRequest: vi.fn(),
    cancelFriendRequest: vi.fn(),
    removeFriend: vi.fn(),
}));

const getFriendsMock = vi.mocked(getFriends);
const getFriendRequestsMock = vi.mocked(getFriendRequests);
const acceptMock = vi.mocked(acceptFriendRequest);
const createDirectRoomMock = vi.mocked(createDirectRoom);

const friendList: FriendList = {
    friends: [
        {
            user: {
                _id: "u1",
                name: "Ana Souza",
                publicId: "ANA12345",
                avatar: "",
                status: "",
                country: "BR",
                city: "São Paulo",
            },
            friendship: { status: "accepted", friendSince: new Date().toISOString() },
        },
    ],
    nextCursor: null,
};

const incomingList: FriendRequestList = {
    requests: [
        {
            requestId: "r1",
            user: {
                _id: "u2",
                name: "Bob Lima",
                publicId: "BOB12345",
                avatar: "",
                status: "",
                country: "PT",
            },
            direction: "incoming",
            createdAt: new Date().toISOString(),
        },
    ],
};

function LocationProbe() {
    const location = useLocation();
    const navigate = useNavigate();
    return (
        <>
            <span data-testid="location">
                {location.pathname}
                {location.search}
            </span>
            <button type="button" onClick={() => navigate(-1)}>
                back-probe
            </button>
            <button type="button" onClick={() => navigate(1)}>
                forward-probe
            </button>
        </>
    );
}

function renderPage(
    initialEntries: string[] = ["/friends"],
    initialIndex?: number,
) {
    return render(
        <MemoryRouter
            initialEntries={initialEntries}
            initialIndex={initialIndex}
        >
            <LocationProbe />
            <Routes>
                <Route
                    path="/friends"
                    element={
                        <FriendsProvider>
                            <FriendsPage />
                        </FriendsProvider>
                    }
                />
                <Route path="/chat/:roomId" element={<p>Chat aberto</p>} />
                <Route path="/origin" element={<p>Origem</p>} />
            </Routes>
        </MemoryRouter>,
    );
}

function emitPresence(users: { userId: string; name: string }[]) {
    act(() => {
        socketMock.handlers.get("user_online")?.(users);
    });
}

describe("FriendsPage", () => {
    beforeEach(() => {
        showToastMock.mockReset();
        socketMock.handlers.clear();
        socketMock.presence.onlineUsers = [{ userId: "u1", name: "Ana" }];
        getFriendsMock.mockReset();
        getFriendRequestsMock.mockReset();
        acceptMock.mockReset();
        createDirectRoomMock.mockReset();
        createDirectRoomMock.mockResolvedValue({ _id: "room-1" } as never);
        getFriendsMock.mockResolvedValue(friendList);
        getFriendRequestsMock.mockImplementation((direction) =>
            Promise.resolve(direction === "incoming" ? incomingList : { requests: [] }),
        );
    });

    it("lista amigos e inicia conversa", async () => {
        renderPage();

        expect(await screen.findByText("Ana Souza")).toBeInTheDocument();
        expect(screen.getByText("São Paulo, Brasil")).toBeInTheDocument();
        expect(screen.getByText("Online")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Mensagem" }));

        await waitFor(() => expect(createDirectRoomMock).toHaveBeenCalledWith("u1"));
        expect(await screen.findByText("Chat aberto")).toBeInTheDocument();
    });

    it("mostra cidade e último acesso de amigo offline", async () => {
        getFriendsMock.mockResolvedValue({
            friends: [
                {
                    user: {
                        _id: "u3",
                        name: "Carla Dias",
                        publicId: "CAR12345",
                        avatar: "",
                        status: "",
                        country: "PT",
                        city: "Lisboa",
                        lastSeen: new Date(
                            Date.now() - 5 * 60 * 1000,
                        ).toISOString(),
                    },
                    friendship: {
                        status: "accepted",
                        friendSince: new Date().toISOString(),
                    },
                },
            ],
            nextCursor: null,
        });

        renderPage();

        expect(await screen.findByText("Carla Dias")).toBeInTheDocument();
        expect(screen.getByText("Lisboa, Portugal")).toBeInTheDocument();
        expect(screen.getByText("Visto há 5 min")).toBeInTheDocument();
    });

    it("atualiza o último acesso quando um amigo fica offline", async () => {
        renderPage();

        expect(await screen.findByText("Online")).toBeInTheDocument();

        socketMock.presence.onlineUsers = [];
        emitPresence([]);

        expect(await screen.findByText("Visto agora")).toBeInTheDocument();
    });

    it("mostra Offline quando o amigo nunca acessou", async () => {
        socketMock.presence.onlineUsers = [];
        getFriendsMock.mockResolvedValue({
            friends: [
                {
                    user: {
                        _id: "u1",
                        name: "Ana Souza",
                        publicId: "ANA12345",
                        avatar: "",
                        status: "",
                        country: "BR",
                        city: "São Paulo",
                        lastSeen: null,
                    },
                    friendship: {
                        status: "accepted",
                        friendSince: new Date().toISOString(),
                    },
                },
            ],
            nextCursor: null,
        });

        renderPage();

        expect(await screen.findByText("Offline")).toBeInTheDocument();
    });

    it("aceita solicitação recebida", async () => {
        renderPage();

        fireEvent.click(await screen.findByRole("link", { name: /Recebidas/ }));
        fireEvent.click(await screen.findByRole("button", { name: "Aceitar" }));

        await waitFor(() => expect(acceptMock).toHaveBeenCalledWith("r1"));
        expect(showToastMock).toHaveBeenCalledWith(
            expect.objectContaining({ type: "success" }),
        );
    });

    it("usa links canônicos e marca a aba atual", async () => {
        renderPage();

        await screen.findByText("Ana Souza");
        const nav = screen.getByRole("navigation", {
            name: "Seções de amizade",
        });
        const friendsLink = within(nav).getByRole("link", { name: /Amigos/ });
        const incomingLink = within(nav).getByRole("link", {
            name: /Recebidas/,
        });
        const outgoingLink = within(nav).getByRole("link", {
            name: /Enviadas/,
        });

        expect(friendsLink).toHaveAttribute("href", "/friends");
        expect(friendsLink).toHaveAttribute("aria-current", "page");
        expect(incomingLink).toHaveAttribute(
            "href",
            "/friends?tab=incoming",
        );
        expect(incomingLink).not.toHaveAttribute("aria-current");
        expect(outgoingLink).toHaveAttribute(
            "href",
            "/friends?tab=outgoing",
        );
        expect(outgoingLink).not.toHaveAttribute("aria-current");
    });

    it("abre a aba Recebidas pela URL compartilhada", async () => {
        renderPage(["/friends?tab=incoming"]);

        expect(await screen.findByText("Bob Lima")).toBeInTheDocument();
        expect(screen.getByTestId("location")).toHaveTextContent(
            "/friends?tab=incoming",
        );
        expect(
            screen.getByRole("link", { name: /Recebidas/ }),
        ).toHaveAttribute("aria-current", "page");
        expect(
            screen.getByRole("link", { name: /Amigos/ }),
        ).not.toHaveAttribute("aria-current");
    });

    it("canonicaliza tab=friends e tab inválida com replace", async () => {
        renderPage(["/origin", "/friends?tab=friends"], 1);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent("/friends"),
        );
        expect(screen.getByTestId("location")).not.toHaveTextContent("tab=");

        fireEvent.click(screen.getByRole("button", { name: "back-probe" }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent("/origin"),
        );
    });

    it("canonicaliza aba desconhecida com replace", async () => {
        renderPage(["/origin", "/friends?tab=unknown"], 1);

        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent("/friends"),
        );
        expect(screen.getByTestId("location")).not.toHaveTextContent("tab=");
    });

    it("acompanha Back/Forward entre as abas", async () => {
        renderPage();

        await screen.findByText("Ana Souza");
        fireEvent.click(screen.getByRole("link", { name: /Recebidas/ }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/friends?tab=incoming",
            ),
        );
        expect(await screen.findByText("Bob Lima")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: /Recebidas/ }),
        ).toHaveAttribute("aria-current", "page");

        fireEvent.click(screen.getByRole("link", { name: /Enviadas/ }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/friends?tab=outgoing",
            ),
        );
        expect(
            screen.getByRole("link", { name: /Enviadas/ }),
        ).toHaveAttribute("aria-current", "page");

        fireEvent.click(screen.getByRole("button", { name: "back-probe" }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/friends?tab=incoming",
            ),
        );
        expect(
            screen.getByRole("link", { name: /Recebidas/ }),
        ).toHaveAttribute("aria-current", "page");

        fireEvent.click(screen.getByRole("button", { name: "forward-probe" }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "/friends?tab=outgoing",
            ),
        );
        expect(
            screen.getByRole("link", { name: /Enviadas/ }),
        ).toHaveAttribute("aria-current", "page");
    });

    it("não refaz as buscas ao trocar de aba", async () => {
        renderPage();

        await screen.findByText("Ana Souza");
        await waitFor(() =>
            expect(getFriendRequestsMock).toHaveBeenCalledTimes(3),
        );
        const friendCalls = getFriendsMock.mock.calls.length;
        const requestCalls = getFriendRequestsMock.mock.calls.length;

        fireEvent.click(screen.getByRole("link", { name: /Recebidas/ }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "tab=incoming",
            ),
        );
        fireEvent.click(screen.getByRole("link", { name: /Enviadas/ }));
        await waitFor(() =>
            expect(screen.getByTestId("location")).toHaveTextContent(
                "tab=outgoing",
            ),
        );

        expect(getFriendsMock).toHaveBeenCalledTimes(friendCalls);
        expect(getFriendRequestsMock).toHaveBeenCalledTimes(requestCalls);
    });

    it("mostra um único link Find people nos estados vazios", async () => {
        getFriendsMock.mockResolvedValue({ friends: [], nextCursor: null });
        getFriendRequestsMock.mockResolvedValue({ requests: [] });
        renderPage();

        const assertEmptyState = async (emptyText: string) => {
            expect(await screen.findByText(emptyText)).toBeInTheDocument();
            const findPeople = screen.getAllByRole("link", {
                name: "Encontrar pessoas",
            });
            expect(findPeople).toHaveLength(1);
            expect(findPeople[0]).toHaveAttribute("href", "/discover");
            expect(
                within(screen.getByRole("status")).queryAllByRole("button"),
            ).toHaveLength(0);
        };

        await assertEmptyState("Você ainda não tem amigos.");
        fireEvent.click(screen.getByRole("link", { name: /Recebidas/ }));
        await assertEmptyState("Nenhuma solicitação recebida.");
        fireEvent.click(screen.getByRole("link", { name: /Enviadas/ }));
        await assertEmptyState("Nenhuma solicitação enviada.");
    });
});