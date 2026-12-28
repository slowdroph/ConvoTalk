import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SessionManager from "../../components/Settings/SessionManager";
import i18n from "../../i18n";
import type { Session } from "../../types";

const { logoutMock, showToastMock, useSessionsMock } = vi.hoisted(() => ({
    logoutMock: vi.fn(),
    showToastMock: vi.fn(),
    useSessionsMock: vi.fn(),
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ logout: logoutMock }),
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../hooks/useSessions", () => ({
    useSessions: useSessionsMock,
}));

const sessions: Session[] = [
    {
        _id: "current",
        deviceType: "desktop",
        deviceLabel: "Chrome",
        ip: "127.0.0.1",
        lastActiveAt: "2026-01-01T00:00:00.000Z",
        createdAt: "2026-01-01T00:00:00.000Z",
        current: true,
    },
];

describe("SessionManager", () => {
    beforeEach(() => {
        logoutMock.mockReset();
        showToastMock.mockReset();
        useSessionsMock.mockReturnValue({
            sessions,
            loading: false,
            error: null,
            removeSession: vi.fn(),
            removeAllOtherSessions: vi.fn(),
        });
    });

    it("encerra a sessão atual em um único clique", () => {
        const { container } = render(<SessionManager />);

        const currentCard = container.querySelector(
            ".bg-primary-soft.border-primary-border",
        );
        expect(currentCard).not.toBeNull();
        expect(currentCard).toHaveClass(
            "bg-primary-soft",
            "border-primary-border",
        );

        const signOut = screen.getByRole("button", {
            name: i18n.t("settings:sessions.signOut"),
        });
        expect(signOut).toHaveClass(
            "text-danger",
            "bg-danger-soft",
            "border-danger-border",
        );
        fireEvent.click(signOut);

        expect(logoutMock).toHaveBeenCalledTimes(1);
    });

    it("mantém as ações das outras sessões", () => {
        useSessionsMock.mockReturnValue({
            sessions: [...sessions, { ...sessions[0], _id: "other", current: false }],
            loading: false,
            error: null,
            removeSession: vi.fn(),
            removeAllOtherSessions: vi.fn(),
        });

        render(<SessionManager />);

        expect(
            screen.getByRole("button", {
                name: i18n.t("settings:sessions.endAria", {
                    device: "Chrome",
                }),
            }),
        ).toHaveClass("text-danger");
        expect(
            screen.getByRole("button", {
                name: i18n.t("settings:sessions.endAllAria"),
            }),
        ).toHaveClass("text-danger");
        expect(
            screen.getByRole("button", {
                name: i18n.t("settings:sessions.signOut"),
            }),
        ).toHaveClass("text-danger");
    });

    it("exibe erro de sessões com tokens de erro", () => {
        useSessionsMock.mockReturnValue({
            sessions: [],
            loading: false,
            error: "Falha ao carregar sessões",
            removeSession: vi.fn(),
            removeAllOtherSessions: vi.fn(),
        });

        render(<SessionManager />);

        const alert = screen.getByRole("alert");
        expect(alert).toHaveTextContent("Falha ao carregar sessões");
        expect(alert).toHaveClass(
            "bg-error-surface",
            "border-error-border",
            "text-error",
        );
    });
});
