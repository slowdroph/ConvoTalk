import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../providers/AuthProvider";
import { useAuth } from "../../hooks/useAuth";
import { getCacheEntry, setCacheEntry } from "../../lib/dataCache";
import type { User } from "../../types";

const apiMock = vi.hoisted(() => {
    const state = {
        token: null as string | null,
        expectedUserId: null as string | null,
        currentUser: null as unknown,
    };
    return {
        state,
        get: vi.fn(),
        post: vi.fn(),
        setAccessToken: vi.fn((token: string | null) => {
            state.token = token;
        }),
        getAccessToken: vi.fn(() => state.token),
        setExpectedUserId: vi.fn((userId: string | null) => {
            state.expectedUserId = userId;
        }),
        getExpectedUserId: vi.fn(() => state.expectedUserId),
        setUnauthorizedHandler: vi.fn(),
        setIdentityMismatchHandler: vi.fn(),
        refreshAccessToken: vi.fn(),
        clearSessionFlag: vi.fn(() => {
            localStorage.removeItem("chat_has_session");
        }),
    };
});

const syncMock = vi.hoisted(() => {
    const listeners = new Set<
        (change: {
            id: string;
            reason: string;
            userId: string | null;
            at: number;
        }) => void
    >();
    return {
        listeners,
        publish: vi.fn(),
        subscribe: vi.fn(
            (
                listener: (change: {
                    id: string;
                    reason: string;
                    userId: string | null;
                    at: number;
                }) => void,
            ) => {
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        ),
    };
});

const { unsubscribeFromPushMock } = vi.hoisted(() => ({
    unsubscribeFromPushMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({
    default: { get: apiMock.get, post: apiMock.post },
    SessionIdentityMismatchError: class SessionIdentityMismatchError extends Error {},
    setAccessToken: apiMock.setAccessToken,
    getAccessToken: apiMock.getAccessToken,
    getExpectedUserId: apiMock.getExpectedUserId,
    setExpectedUserId: apiMock.setExpectedUserId,
    setUnauthorizedHandler: apiMock.setUnauthorizedHandler,
    setIdentityMismatchHandler: apiMock.setIdentityMismatchHandler,
    refreshAccessToken: apiMock.refreshAccessToken,
    clearSessionFlag: apiMock.clearSessionFlag,
}));

vi.mock("../../services/sessionSync", () => ({
    publishSessionChange: syncMock.publish,
    subscribeSessionChanges: syncMock.subscribe,
}));

vi.mock("../../services/push", () => ({
    unsubscribeFromPush: unsubscribeFromPushMock,
}));

const userA = {
    _id: "user-a",
    name: "Ana",
    email: "ana@example.com",
    publicId: "ANA1",
    verified: true,
} as User;

const userB = {
    _id: "user-b",
    name: "Bia",
    email: "bia@example.com",
    publicId: "BIA1",
    verified: true,
} as User;

function Probe() {
    const { user, logout, login } = useAuth();
    return (
        <div>
            <span data-testid="user">{user?.name ?? "logged-out"}</span>
            <button type="button" onClick={() => void logout()}>
                sair
            </button>
            <button
                type="button"
                onClick={() => void login("bia@example.com", "secret")}
            >
                entrar
            </button>
        </div>
    );
}

async function renderSignedIn(user: User = userA) {
    localStorage.setItem("chat_has_session", "1");
    localStorage.setItem("user", JSON.stringify(user));
    apiMock.state.currentUser = user;
    apiMock.refreshAccessToken.mockResolvedValue("token-a");
    apiMock.get.mockImplementation((url: string) => {
        if (url === "/user/me") {
            return Promise.resolve({ data: apiMock.state.currentUser });
        }
        return Promise.resolve({ data: {} });
    });

    render(
        <AuthProvider>
            <Probe />
        </AuthProvider>,
    );

    await waitFor(() =>
        expect(screen.getByTestId("user")).toHaveTextContent(user.name),
    );
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith("/user/me"));
    return syncMock.listeners.values().next().value as (change: {
        id: string;
        reason: string;
        userId: string | null;
        at: number;
    }) => void;
}

describe("AuthProvider", () => {
    beforeEach(() => {
        localStorage.clear();
        apiMock.state.token = null;
        apiMock.state.expectedUserId = null;
        apiMock.state.currentUser = null;
        apiMock.get.mockReset();
        apiMock.post.mockReset();
        apiMock.setAccessToken.mockClear();
        apiMock.getAccessToken.mockClear();
        apiMock.setExpectedUserId.mockClear();
        apiMock.getExpectedUserId.mockClear();
        apiMock.setUnauthorizedHandler.mockClear();
        apiMock.setIdentityMismatchHandler.mockClear();
        apiMock.refreshAccessToken.mockReset();
        apiMock.clearSessionFlag.mockClear();
        syncMock.listeners.clear();
        syncMock.publish.mockReset();
        syncMock.subscribe.mockClear();
        unsubscribeFromPushMock.mockReset();
        unsubscribeFromPushMock.mockResolvedValue(undefined);
    });

    afterEach(() => {
        syncMock.listeners.clear();
    });

    it("sincroniza outra conta ao receber login de outra aba, mostrando overlay", async () => {
        const listener = await renderSignedIn(userA);

        let resolveRefresh!: (token: string) => void;
        apiMock.refreshAccessToken.mockReset();
        apiMock.refreshAccessToken.mockImplementationOnce(
            () =>
                new Promise<string>((resolve) => {
                    resolveRefresh = resolve;
                }),
        );
        localStorage.setItem("user", JSON.stringify(userB));
        localStorage.setItem("chat_has_session", "1");
        apiMock.state.currentUser = userB;

        act(() => {
            listener({
                id: "change-1",
                reason: "login",
                userId: "user-b",
                at: Date.now(),
            });
        });

        expect(screen.getByRole("status")).toHaveTextContent(
            "Sincronizando sessão...",
        );
        expect(screen.queryByTestId("user")).not.toBeInTheDocument();

        await act(async () => {
            resolveRefresh("token-b");
        });

        await waitFor(() =>
            expect(screen.getByTestId("user")).toHaveTextContent("Bia"),
        );
        expect(apiMock.state.expectedUserId).toBe("user-b");
        expect(apiMock.state.token).toBe("token-b");
        expect(localStorage.getItem("user")).toContain("user-b");
        expect(
            screen.getByText(
                "Sua conta foi alterada em outra aba. O app foi sincronizado com a conta atual.",
            ),
        ).toBeInTheDocument();
    });

    it("ignora login da mesma conta em outra aba", async () => {
        const listener = await renderSignedIn(userA);
        const refreshCalls = apiMock.refreshAccessToken.mock.calls.length;
        const getCalls = apiMock.get.mock.calls.length;

        act(() => {
            listener({
                id: "change-2",
                reason: "login",
                userId: "user-a",
                at: Date.now(),
            });
        });

        expect(apiMock.refreshAccessToken).toHaveBeenCalledTimes(refreshCalls);
        expect(apiMock.get).toHaveBeenCalledTimes(getCalls);
        expect(screen.getByTestId("user")).toHaveTextContent("Ana");
    });

    it("encerra a sessão local ao receber logout de outra aba e limpa o cache", async () => {
        const listener = await renderSignedIn(userA);
        setCacheEntry("user-a", "rooms", ["room"]);
        localStorage.removeItem("chat_has_session");
        localStorage.removeItem("user");

        await act(async () => {
            listener({
                id: "change-3",
                reason: "logout",
                userId: null,
                at: Date.now(),
            });
        });

        await waitFor(() =>
            expect(screen.getByTestId("user")).toHaveTextContent("logged-out"),
        );
        expect(getCacheEntry("user-a", "rooms")).toBeUndefined();
        expect(apiMock.state.expectedUserId).toBeNull();
        expect(apiMock.state.token).toBeNull();
        expect(
            screen.getByText("Sua sessão foi encerrada em outra aba."),
        ).toBeInTheDocument();
    });

    it("faz logout local, publica o evento e encerra a sessão remota", async () => {
        await renderSignedIn(userA);
        setCacheEntry("user-a", "rooms", ["room"]);
        apiMock.post.mockResolvedValue({ data: {} });

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "sair" }));
        });

        await waitFor(() =>
            expect(screen.getByTestId("user")).toHaveTextContent("logged-out"),
        );
        expect(localStorage.getItem("chat_has_session")).toBeNull();
        expect(localStorage.getItem("user")).toBeNull();
        expect(getCacheEntry("user-a", "rooms")).toBeUndefined();
        expect(syncMock.publish).toHaveBeenCalledWith("logout", null);
        expect(unsubscribeFromPushMock).toHaveBeenCalledTimes(1);
        expect(apiMock.post).toHaveBeenCalledWith("/auth/logout");
    });

    it("publica login e aplica a nova identidade", async () => {
        localStorage.setItem("chat_has_session", "1");
        localStorage.setItem("user", JSON.stringify(userA));
        apiMock.state.currentUser = userA;
        apiMock.refreshAccessToken.mockResolvedValue("token-a");
        apiMock.get.mockResolvedValue({ data: userA });
        apiMock.post.mockResolvedValue({
            data: { token: "token-b", user: userB },
        });

        render(
            <AuthProvider>
                <Probe />
            </AuthProvider>,
        );
        await waitFor(() =>
            expect(apiMock.get).toHaveBeenCalledWith("/user/me"),
        );

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "entrar" }));
        });

        await waitFor(() =>
            expect(screen.getByTestId("user")).toHaveTextContent("Bia"),
        );
        expect(syncMock.publish).toHaveBeenCalledWith("login", "user-b");
        expect(apiMock.state.expectedUserId).toBe("user-b");
        expect(apiMock.state.token).toBe("token-b");
        expect(localStorage.getItem("chat_has_session")).toBe("1");
    });
});
