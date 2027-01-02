import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import AppRail from "../../components/Navigation/AppRail";
import ChatHeaderActions from "../../components/Chat/ChatHeaderActions";
import Sidebar from "../../components/Sidebar/Sidebar";
import {
    ACTIVITY_ITEM,
    MOBILE_NAV_ITEMS,
    NAV_ITEMS,
    isActivityRoute,
} from "../../components/Navigation/navigation";
import { ActivityContext } from "../../contexts/ActivityContext";
import type { ActivityContextType } from "../../contexts/ActivityContext";
import ActivityUtilityLink from "../../features/activity/components/ActivityUtilityLink";

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock("../../hooks/useRooms", () => ({
    useRooms: () => ({ totalUnread: 0 }),
}));

vi.mock("../../components/Sidebar/RoomList", () => ({
    default: () => <div>Room A</div>,
}));

vi.mock("../../components/Sidebar/UserSearchModal", () => ({
    default: () => null,
}));

vi.mock("../../features/groups/components/CreateGroupDialog", () => ({
    default: () => null,
}));

const originalMatchMedia = Object.getOwnPropertyDescriptor(
    window,
    "matchMedia",
);

function installMatchMedia(isDesktop: boolean) {
    const mql = {
        matches: isDesktop,
        media: "(min-width: 1024px)",
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    };
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: vi.fn(() => mql),
    });
}

function makeActivityContext(
    overrides: Partial<ActivityContextType> = {},
): ActivityContextType {
    return {
        unreadCount: null,
        unreadCountComplete: false,
        countStatus: "loading",
        subscribe: vi.fn(() => () => {}),
        refreshCount: vi.fn(),
        markActivityRead: vi.fn(),
        markAllActivityRead: vi.fn(),
        captureListCountToken: vi.fn(() => 1),
        applyListCountSnapshot: vi.fn(() => true),
        ...overrides,
    };
}

function renderWithActivity(
    node: React.ReactNode,
    options: {
        path?: string;
        activity?: Partial<ActivityContextType>;
    } = {},
) {
    return render(
        <ActivityContext.Provider value={makeActivityContext(options.activity)}>
            <MemoryRouter initialEntries={[options.path ?? "/activity"]}>
                {node}
            </MemoryRouter>
        </ActivityContext.Provider>,
    );
}

const chatHeaderProps = {
    roomType: "direct" as const,
    canManageGroup: false,
    callDisabled: false,
    onStartCall: vi.fn(),
    isBlocked: false,
    onToggleBlock: vi.fn(),
    searchOpen: false,
    onToggleSearch: vi.fn(),
    onOpenExport: vi.fn(),
    onOpenPinned: vi.fn(),
    onOpenGroupSettings: vi.fn(),
    onClearConversation: vi.fn(),
};

const sidebarProps = {
    rooms: [],
    activeRoom: null,
    onSelectRoom: vi.fn(),
    onConversationCreated: vi.fn(),
    onGroupCreated: vi.fn(),
    onDeleteRoom: vi.fn(),
    unreadCounts: {},
    mentionUnreadCounts: {},
};

beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
});

afterEach(() => {
    cleanup();
    if (originalMatchMedia) {
        Object.defineProperty(window, "matchMedia", originalMatchMedia);
    } else {
        Reflect.deleteProperty(window, "matchMedia");
    }
});

describe("Activity D7 navigation constants", () => {
    it("keeps five primary and bottom-nav destinations and keeps Activity out of them", () => {
        expect(NAV_ITEMS).toHaveLength(5);
        expect(MOBILE_NAV_ITEMS).toHaveLength(5);
        expect(MOBILE_NAV_ITEMS.map((item) => item.to)).toEqual(
            NAV_ITEMS.map((item) => item.to),
        );
        expect(NAV_ITEMS.some((item) => item.to === ACTIVITY_ITEM.to)).toBe(
            false,
        );
        expect(
            MOBILE_NAV_ITEMS.some((item) => item.to === ACTIVITY_ITEM.to),
        ).toBe(false);
        expect(ACTIVITY_ITEM.to).toBe("/activity");
        expect(isActivityRoute("/activity")).toBe(true);
        expect(isActivityRoute("/activity/any")).toBe(true);
        expect(isActivityRoute("/activityx")).toBe(false);
    });
});

describe("Activity badges and utility links", () => {
    it.each([
        {
            name: "exact confirmed count",
            state: {
                unreadCount: 3,
                unreadCountComplete: true,
                countStatus: "confirmed" as const,
            },
            badgeText: "3",
            badgeKind: "exact",
            stale: false,
            accessibleName: "Activity, 3 unread activity items",
        },
        {
            name: "lower-bound incomplete count",
            state: {
                unreadCount: 500,
                unreadCountComplete: false,
                countStatus: "confirmed" as const,
            },
            badgeText: "500+",
            badgeKind: "lower-bound",
            stale: false,
            accessibleName: "Activity, At least 500 unread activity items",
        },
        {
            name: "incomplete zero count",
            state: {
                unreadCount: 0,
                unreadCountComplete: false,
                countStatus: "confirmed" as const,
            },
            badgeText: null,
            badgeKind: null,
            stale: false,
            accessibleName: "Activity",
        },
        {
            name: "loading count",
            state: {
                unreadCount: null,
                unreadCountComplete: false,
                countStatus: "loading" as const,
            },
            badgeText: null,
            badgeKind: null,
            stale: false,
            accessibleName: "Activity",
        },
        {
            name: "stale snapshot count",
            state: {
                unreadCount: 2,
                unreadCountComplete: true,
                countStatus: "stale" as const,
            },
            badgeText: "2",
            badgeKind: "exact",
            stale: true,
            accessibleName:
                "Activity, 2 unread activity items (stale count)",
        },
        {
            name: "initial stale without snapshot",
            state: {
                unreadCount: null,
                unreadCountComplete: false,
                countStatus: "stale" as const,
            },
            badgeText: null,
            badgeKind: null,
            stale: false,
            accessibleName: "Activity",
        },
    ])(
        "renders the rail utility link for $name",
        ({ state, badgeText, badgeKind, stale, accessibleName }) => {
            renderWithActivity(
                <ActivityUtilityLink variant="rail" />,
                {
                    path: "/activity",
                    activity: state,
                },
            );

            const link = screen.getByRole("link", {
                name: accessibleName,
            });
            expect(link).toHaveAttribute("href", "/activity");
            expect(link).toHaveAttribute("aria-current", "page");
            expect(link).toHaveClass("min-h-11");
            expect(link).toHaveTextContent("Activity");

            const badge = link.querySelector("[data-activity-badge]");
            if (badgeText === null) {
                expect(badge).toBeNull();
            } else {
                expect(badge).not.toBeNull();
                expect(badge).toHaveTextContent(badgeText);
                expect(badge).toHaveAttribute(
                    "data-activity-badge",
                    badgeKind as string,
                );
                if (stale) {
                    expect(badge).toHaveAttribute("data-stale", "true");
                } else {
                    expect(badge).not.toHaveAttribute("data-stale");
                }
            }
        },
    );

    it("localizes the Activity utility label and badge accessible name in pt-BR", async () => {
        await i18n.changeLanguage("pt-BR");
        renderWithActivity(
            <ActivityUtilityLink variant="row" />,
            {
                path: "/profile",
                activity: {
                    unreadCount: 1,
                    unreadCountComplete: true,
                    countStatus: "confirmed",
                },
            },
        );

        const link = screen.getByRole("link", {
            name: "Atividade, 1 item de atividade não lido",
        });
        expect(link).toHaveAttribute("title", "Atividade");
        expect(link).toHaveAttribute("href", "/activity");
        expect(link).not.toHaveAttribute("aria-current");
        expect(link).toHaveClass("min-h-11");
        expect(link).toHaveTextContent("Atividade");
    });

    it("renders a 44px icon bell link and works outside a router", () => {
        renderWithActivity(
            <ActivityUtilityLink variant="icon" />,
            {
                path: "/chat",
                activity: {
                    unreadCount: 2,
                    unreadCountComplete: false,
                    countStatus: "confirmed",
                },
            },
        );
        const link = screen.getByRole("link", {
            name: "Activity, At least 2 unread activity items",
        });
        expect(link).toHaveClass("h-11", "w-11");
        expect(link).toHaveAttribute("href", "/activity");
        cleanup();

        render(
            <ActivityContext.Provider value={makeActivityContext()}>
                <ActivityUtilityLink variant="icon" />
            </ActivityContext.Provider>,
        );
        const fallback = screen.getByRole("link", { name: "Activity" });
        expect(fallback.tagName).toBe("A");
        expect(fallback).toHaveAttribute("href", "/activity");
    });
});

describe("Activity D7 surfaces", () => {
    it("renders the Activity rail utility beside Settings on the desktop rail with a separate badge", () => {
        renderWithActivity(<AppRail />, {
            path: "/activity",
            activity: {
                unreadCount: 4,
                unreadCountComplete: true,
                countStatus: "confirmed",
            },
        });

        const nav = screen.getByRole("navigation", {
            name: "Main navigation",
        });
        expect(nav).toHaveClass("hidden", "lg:flex");
        const activityLink = within(nav).getByRole("link", {
            name: "Activity, 4 unread activity items",
        });
        const settingsLink = within(nav).getByRole("link", {
            name: "Settings",
        });
        expect(activityLink).toHaveAttribute("href", "/activity");
        expect(activityLink).toHaveAttribute("aria-current", "page");
        expect(activityLink).toHaveTextContent("4");
        expect(settingsLink).toHaveAttribute("href", "/settings");
        expect(settingsLink).not.toHaveTextContent("4");

        const links = within(nav).getAllByRole("link");
        expect(links.indexOf(activityLink)).toBeLessThan(
            links.indexOf(settingsLink),
        );
        for (const name of ["Chat", "Feed", "Discover", "Friends", "Profile"]) {
            expect(
                within(nav).getByRole("link", { name }),
            ).toBeInTheDocument();
        }
    });

    it("shows the Chat header bell below lg and hides it at lg", () => {
        installMatchMedia(false);
        render(
            <ActivityContext.Provider
                value={makeActivityContext({
                    unreadCount: 2,
                    unreadCountComplete: true,
                    countStatus: "confirmed",
                })}
            >
                <MemoryRouter initialEntries={["/chat/room-1"]}>
                    <ChatHeaderActions {...chatHeaderProps} />
                </MemoryRouter>
            </ActivityContext.Provider>,
        );
        const bell = screen.getByRole("link", {
            name: "Activity, 2 unread activity items",
        });
        expect(bell).toHaveAttribute("href", "/activity");
        expect(bell).toHaveClass("h-11", "w-11", "lg:hidden");

        cleanup();
        installMatchMedia(true);
        render(
            <ActivityContext.Provider
                value={makeActivityContext({
                    unreadCount: 2,
                    unreadCountComplete: true,
                    countStatus: "confirmed",
                })}
            >
                <MemoryRouter initialEntries={["/chat/room-1"]}>
                    <ChatHeaderActions {...chatHeaderProps} />
                </MemoryRouter>
            </ActivityContext.Provider>,
        );
        expect(
            screen.queryByRole("link", { name: /Activity/ }),
        ).not.toBeInTheDocument();
    });

    it("shows the Sidebar bell only while the mobile drawer is open and never on desktop", () => {
        installMatchMedia(false);
        function DrawerHarness() {
            const [open, setOpen] = useState(false);
            return (
                <>
                    <button type="button" onClick={() => setOpen(true)}>
                        Open conversations
                    </button>
                    <Sidebar
                        {...sidebarProps}
                        isOpen={open}
                        onClose={() => setOpen(false)}
                    />
                </>
            );
        }
        renderWithActivity(<DrawerHarness />, { path: "/chat" });

        expect(
            document.querySelector('a[href="/activity"]'),
        ).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Open conversations" }),
        );
        const dialog = screen.getByRole("dialog");
        const close = within(dialog).getByRole("button", {
            name: i18n.t("chat:sidebar.closeAria"),
        });
        expect(close).toHaveFocus();
        const bell = within(dialog).getByRole("link", {
            name: "Activity",
        });
        expect(bell).toHaveAttribute("href", "/activity");
        expect(bell).toHaveClass("h-11", "w-11");
        cleanup();

        installMatchMedia(true);
        renderWithActivity(
            <Sidebar
                {...sidebarProps}
                isOpen={true}
                onClose={vi.fn()}
            />,
            { path: "/chat" },
        );
        expect(
            screen.queryByRole("link", { name: /Activity/ }),
        ).not.toBeInTheDocument();
    });
});
