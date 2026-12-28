import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import NotificationSettings from "../../components/Settings/NotificationSettings";
import i18n from "../../i18n";
import * as pushService from "../../services/push";

vi.mock("../../services/push", () => ({
    isPushSupported: vi.fn(),
    getCurrentPushSubscription: vi.fn(),
    subscribeToPush: vi.fn(),
    unsubscribeFromPush: vi.fn(),
}));

const isPushSupported = vi.mocked(pushService.isPushSupported);
const getCurrentPushSubscription = vi.mocked(
    pushService.getCurrentPushSubscription,
);
const subscribeToPush = vi.mocked(pushService.subscribeToPush);
const unsubscribeFromPush = vi.mocked(pushService.unsubscribeFromPush);

let notificationPermission: NotificationPermission;
let requestPermission: ReturnType<typeof vi.fn>;

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.removeItem("notifications:sound");
    localStorage.removeItem("notifications:browser");
    localStorage.removeItem("notifications:title-badge");
    isPushSupported.mockReturnValue(true);
    getCurrentPushSubscription.mockResolvedValue(null);
    subscribeToPush.mockResolvedValue(true);
    unsubscribeFromPush.mockResolvedValue(true);
    notificationPermission = "default";
    requestPermission = vi.fn(async () => notificationPermission);
    vi.stubGlobal("Notification", {
        get permission() {
            return notificationPermission;
        },
        requestPermission,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("NotificationSettings", () => {
    it("alterna som e contador no título persistindo preferências", () => {
        render(<NotificationSettings />);
        const switches = screen.getAllByRole("switch");
        expect(switches).toHaveLength(3);
        expect(switches[0]).toHaveAttribute("aria-checked", "true");
        expect(switches[2]).toHaveAttribute("aria-checked", "true");

        fireEvent.click(switches[0]);
        fireEvent.click(switches[2]);

        expect(switches[0]).toHaveAttribute("aria-checked", "false");
        expect(switches[2]).toHaveAttribute("aria-checked", "false");
        expect(localStorage.getItem("notifications:sound")).toBe("false");
        expect(localStorage.getItem("notifications:title-badge")).toBe("false");
    });

    it("sincroniza inscrição push existente quando a permissão já foi concedida", async () => {
        notificationPermission = "granted";
        getCurrentPushSubscription.mockResolvedValue({
            endpoint: "https://push.example.com/sub",
            toJSON: () => ({}),
        } as PushSubscription);

        render(<NotificationSettings />);

        await waitFor(() =>
            expect(screen.getAllByRole("switch")[1]).toHaveAttribute(
                "aria-checked",
                "true",
            ),
        );
        expect(localStorage.getItem("notifications:browser")).toBe("true");
    });

    it("pede permissão, assina push e ativa notificações do navegador", async () => {
        notificationPermission = "default";
        requestPermission.mockResolvedValue("granted");
        render(<NotificationSettings />);
        const browserSwitch = screen.getAllByRole("switch")[1];

        fireEvent.click(browserSwitch);

        await waitFor(() => expect(requestPermission).toHaveBeenCalled());
        await waitFor(() => expect(subscribeToPush).toHaveBeenCalled());
        await waitFor(() =>
            expect(browserSwitch).toHaveAttribute("aria-checked", "true"),
        );
        expect(localStorage.getItem("notifications:browser")).toBe("true");
    });

    it("mantém push desativado quando permissão é negada", async () => {
        notificationPermission = "default";
        requestPermission.mockResolvedValue("denied");
        const { container } = render(<NotificationSettings />);
        const browserSwitch = screen.getAllByRole("switch")[1];

        fireEvent.click(browserSwitch);

        await waitFor(() => expect(requestPermission).toHaveBeenCalled());
        await waitFor(() =>
            expect(browserSwitch).toHaveAttribute("aria-checked", "false"),
        );
        await waitFor(() => expect(browserSwitch).toBeDisabled());
        const warning = container.querySelector(".bg-warning-surface");
        expect(warning).not.toBeNull();
        expect(warning).toHaveClass(
            "bg-warning-surface",
            "border-warning-border",
            "text-warning",
        );
        expect(warning).toHaveTextContent(
            i18n.t("settings:notifications.permissionDenied"),
        );
        expect(subscribeToPush).not.toHaveBeenCalled();
        expect(localStorage.getItem("notifications:browser")).toBe("false");
    });

    it("desassina push ao desativar notificações do navegador", async () => {
        notificationPermission = "granted";
        getCurrentPushSubscription.mockResolvedValue({
            endpoint: "https://push.example.com/sub",
            toJSON: () => ({}),
        } as PushSubscription);
        render(<NotificationSettings />);
        const browserSwitch = screen.getAllByRole("switch")[1];
        await waitFor(() =>
            expect(browserSwitch).toHaveAttribute("aria-checked", "true"),
        );

        fireEvent.click(browserSwitch);

        await waitFor(() => expect(unsubscribeFromPush).toHaveBeenCalled());
        await waitFor(() =>
            expect(browserSwitch).toHaveAttribute("aria-checked", "false"),
        );
        expect(localStorage.getItem("notifications:browser")).toBe("false");
    });

    it("alterna preferência diretamente quando push não é suportado", async () => {
        isPushSupported.mockReturnValue(false);
        render(<NotificationSettings />);
        const browserSwitch = screen.getAllByRole("switch")[1];

        fireEvent.click(browserSwitch);

        expect(browserSwitch).toHaveAttribute("aria-checked", "true");
        expect(requestPermission).not.toHaveBeenCalled();
        expect(subscribeToPush).not.toHaveBeenCalled();
        expect(localStorage.getItem("notifications:browser")).toBe("true");
    });

    it("expõe nomes e descrições acessíveis para os switches", () => {
        render(<NotificationSettings />);

        const sound = screen.getByRole("switch", {
            name: i18n.t("settings:notifications.soundTitle"),
        });
        expect(sound).toHaveClass("h-11", "w-11");
        expect(sound).toHaveAccessibleDescription(
            i18n.t("settings:notifications.soundDescription"),
        );

        const browser = screen.getByRole("switch", {
            name: i18n.t("settings:notifications.browserTitle"),
        });
        expect(browser).toHaveAccessibleDescription(
            i18n.t("settings:notifications.browserDescription"),
        );

        const badge = screen.getByRole("switch", {
            name: i18n.t("settings:notifications.badgeTitle"),
        });
        expect(badge).toHaveAccessibleDescription(
            i18n.t("settings:notifications.badgeDescription"),
        );
    });
});
