import type { Dispatch, SetStateAction } from "react";
import { useEffect, useState } from "react";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RoomList from "../../components/Sidebar/RoomList";
import ArchivedConversations from "../../features/chat/conversation/components/ArchivedConversations";
import { RoomsContext, type RoomsContextType } from "../../contexts/RoomsContext";
import i18n from "../../i18n";
import type {
    ConversationMutationResult,
    ConversationPreferencesPatch,
} from "../../features/chat/conversation/types";
import {
    selectArchivedUnreadHint,
    selectConversationSections,
    selectMentionUnreadCountMap,
    selectUnreadCountMap,
} from "../../features/chat/conversation/selectors";
import type { PublicUser, Room } from "../../types";

const {
    showToastMock,
    deleteConversationMock,
    leaveConversationMock,
} = vi.hoisted(() => ({
    showToastMock: vi.fn(),
    deleteConversationMock: vi.fn(),
    leaveConversationMock: vi.fn(),
}));

vi.mock("../../contexts/ToastContext", () => ({
    useToast: () => ({ showToast: showToastMock }),
}));

vi.mock("../../services/rooms", () => ({
    deleteConversation: deleteConversationMock,
    leaveConversation: leaveConversationMock,
}));

vi.mock("../../hooks/useAuth", () => ({
    useAuth: () => ({
        user: { _id: "me", name: "Me", publicId: "me", avatar: "" },
    }),
}));

vi.mock("../../hooks/useSocket", () => ({
    useSocket: () => ({ onlineUsers: [] }),
}));

function publicUser(id: string, name: string): PublicUser {
    return { _id: id, name, publicId: id, avatar: "" };
}

function makeRoom(overrides: Partial<Room> = {}): Room {
    const id = overrides._id ?? "r1";
    const name = overrides.name ?? `Room ${id}`;
    return {
        _id: id,
        name,
        description: "",
        type: "direct",
        participants: [publicUser("me", "Me"), publicUser("other", name)],
        preferences: {
            pinned: false,
            muted: false,
            archived: false,
            markedUnread: false,
        },
        unreadCount: 0,
        mentionUnreadCount: 0,
        revision: 1,
        lastMessageAt: "2026-12-30T10:00:00.000Z",
        lastMessagePreview: "Hello",
        ...overrides,
    };
}

type TestPreferencesPatch = Partial<{
    pinned: boolean;
    muted: boolean;
    archived: boolean;
    markedUnread: boolean;
}>;

function setPreferences(
    roomId: string,
    patch: TestPreferencesPatch,
): (room: Room) => Room {
    return (room) =>
        room._id === roomId
            ? {
                  ...room,
                  preferences: {
                      ...(room.preferences ?? {
                          pinned: false,
                          muted: false,
                          archived: false,
                          markedUnread: false,
                      }),
                      ...patch,
                  },
              }
            : room;
}

function renderRoomList({
    rooms: initialRooms,
    activeRoom = null,
    onSelectRoom = vi.fn(),
}: {
    rooms: Room[];
    activeRoom?: string | null;
    onSelectRoom?: (roomId: string) => void;
}) {
    const actions = {
        updateRooms: null as Dispatch<SetStateAction<Room[]>> | null,
        setRoomPreferences: vi.fn(
            async (
                roomId: string,
                patch: ConversationPreferencesPatch,
            ): Promise<ConversationMutationResult> => {
                actions.updateRooms?.((prev) =>
                    prev.map(setPreferences(roomId, patch)),
                );
                return { ok: true };
            },
        ),
        markRoomUnread: vi.fn(
            async (roomId: string): Promise<ConversationMutationResult> => {
                actions.updateRooms?.((prev) =>
                    prev.map(setPreferences(roomId, { markedUnread: true })),
                );
                return { ok: true };
            },
        ),
        removeRoom: vi.fn((roomId: string) => {
            actions.updateRooms?.((prev) =>
                prev.filter((room) => room._id !== roomId),
            );
        }),
        requestRoomRead: vi.fn(
            async (): Promise<ConversationMutationResult> => ({ ok: true }),
        ),
    };

    function Harness() {
        const [rooms, setRooms] = useState(initialRooms);
        useEffect(() => {
            actions.updateRooms = setRooms;
            return () => {
                actions.updateRooms = null;
            };
        }, []);
        const sections = selectConversationSections(
            rooms,
        ) as RoomsContextType["sections"];
        const value: RoomsContextType = {
            rooms,
            roomsLoading: false,
            roomsError: null,
            activeRoom,
            unreadCounts: selectUnreadCountMap(rooms),
            mentionUnreadCounts: selectMentionUnreadCountMap(rooms),
            totalUnread: rooms.reduce(
                (sum, room) => sum + (room.unreadCount ?? 0),
                0,
            ),
            sections,
            archivedUnreadHint: selectArchivedUnreadHint(rooms),
            loadRooms: vi.fn(async () => rooms),
            setActiveRoom: vi.fn(),
            requestRoomRead: actions.requestRoomRead,
            setRoomPreferences: actions.setRoomPreferences,
            markRoomUnread: actions.markRoomUnread,
            removeRoom: actions.removeRoom,
            updateRoom: vi.fn(),
            isRoomMuted: (roomId: string) =>
                rooms.find((room) => room._id === roomId)?.preferences
                    ?.muted === true,
        };
        return (
            <RoomsContext.Provider value={value}>
                <RoomList
                    rooms={rooms}
                    activeRoom={activeRoom}
                    onSelectRoom={onSelectRoom}
                    unreadCounts={selectUnreadCountMap(rooms)}
                    mentionUnreadCounts={selectMentionUnreadCountMap(rooms)}
                />
            </RoomsContext.Provider>
        );
    }

    const result = render(<Harness />);
    return { ...result, actions, onSelectRoom };
}

function openMenuFor(roomName: string): HTMLElement {
    fireEvent.click(
        screen.getByRole("button", {
            name: i18n.t("chat:sidebar.actions.menuFor", { name: roomName }),
        }),
    );
    return screen.getByRole("menu");
}

function rowOpenButton(roomName: string): HTMLElement {
    const text = screen.getByText(roomName);
    const button = text.closest("button");
    if (!button) throw new Error(`No row button for ${roomName}`);
    return button;
}

beforeEach(() => {
    vi.clearAllMocks();
    deleteConversationMock.mockResolvedValue({ message: "ok" });
    leaveConversationMock.mockResolvedValue({});
});

describe("RoomList sections and archived view", () => {
    it("renders Pinned, Recent and the Archived entry in canonical order with count and unread hint", () => {
        const rooms = [
            makeRoom({
                _id: "pinned-old",
                name: "Pinned Old",
                lastMessageAt: "2026-12-29T10:00:00.000Z",
                preferences: {
                    pinned: true,
                    muted: false,
                    archived: false,
                    markedUnread: false,
                },
            }),
            makeRoom({
                _id: "recent-new",
                name: "Recent New",
                lastMessageAt: "2026-12-30T12:00:00.000Z",
            }),
            makeRoom({
                _id: "pinned-new",
                name: "Pinned New",
                lastMessageAt: "2026-12-30T11:00:00.000Z",
                preferences: {
                    pinned: true,
                    muted: false,
                    archived: false,
                    markedUnread: false,
                },
            }),
            makeRoom({
                _id: "recent-old",
                name: "Recent Old",
                lastMessageAt: "2026-12-28T10:00:00.000Z",
            }),
            makeRoom({
                _id: "archived-read",
                name: "Archived Read",
                preferences: {
                    pinned: false,
                    muted: false,
                    archived: true,
                    markedUnread: false,
                },
            }),
            makeRoom({
                _id: "archived-unread",
                name: "Archived Unread",
                unreadCount: 2,
                preferences: {
                    pinned: true,
                    muted: false,
                    archived: true,
                    markedUnread: false,
                },
            }),
        ];

        renderRoomList({ rooms });

        const pinnedHeading = screen.getByRole("heading", {
            name: i18n.t("chat:sidebar.sections.pinned"),
        });
        const recentHeading = screen.getByRole("heading", {
            name: i18n.t("chat:sidebar.sections.recent"),
        });
        expect(pinnedHeading.compareDocumentPosition(recentHeading)).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );

        const pinnedSection = pinnedHeading.closest("section");
        const recentSection = recentHeading.closest("section");
        expect(pinnedSection).not.toBeNull();
        expect(recentSection).not.toBeNull();
        expect(
            within(pinnedSection as HTMLElement)
                .getAllByRole("heading", { level: 2 })
                .map((node) => node.textContent),
        ).toEqual(["Pinned New", "Pinned Old"]);
        expect(
            within(recentSection as HTMLElement)
                .getAllByRole("heading", { level: 2 })
                .map((node) => node.textContent),
        ).toEqual(["Recent New", "Recent Old"]);

        const archivedEntry = screen.getByRole("button", {
            name: i18n.t("chat:sidebar.archived.entryAriaUnread", {
                count: 2,
            }),
        });
        expect(
            archivedEntry.compareDocumentPosition(recentSection as HTMLElement),
        ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
        expect(archivedEntry).toHaveClass("min-h-11");
        expect(within(archivedEntry).getByText("2")).toBeInTheDocument();
        expect(
            screen.queryByText("3"),
        ).not.toBeInTheDocument();
    });

    it("uses the neutral archived entry label when archived rooms are read and opens the archived view", async () => {
        const onSelectRoom = vi.fn();
        renderRoomList({
            rooms: [
                makeRoom({ _id: "active", name: "Active Room" }),
                makeRoom({
                    _id: "archived",
                    name: "Archived Room",
                    preferences: {
                        pinned: true,
                        muted: false,
                        archived: true,
                        markedUnread: false,
                    },
                }),
            ],
            onSelectRoom,
        });

        const entry = screen.getByRole("button", {
            name: i18n.t("chat:sidebar.archived.entryAria", { count: 1 }),
        });
        fireEvent.click(entry);

        const back = screen.getByRole("button", {
            name: i18n.t("chat:sidebar.archived.back"),
        });
        expect(back).toHaveClass("min-h-11");
        await waitFor(() => expect(back).toHaveFocus());
        expect(
            screen.getByRole("heading", {
                name: i18n.t("chat:sidebar.sections.archived"),
            }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("heading", {
                name: i18n.t("chat:sidebar.sections.pinned"),
            }),
        ).not.toBeInTheDocument();
        expect(rowOpenButton("Archived Room")).toBeInTheDocument();

        fireEvent.click(rowOpenButton("Archived Room"));
        expect(onSelectRoom).toHaveBeenCalledWith("archived");
        expect(
            screen.getByRole("button", {
                name: i18n.t("chat:sidebar.archived.back"),
            }),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:sidebar.archived.back"),
            }),
        );
        expect(
            screen.getByRole("heading", {
                name: i18n.t("chat:sidebar.sections.recent"),
            }),
        ).toBeInTheDocument();
    });

    it("unarchiving the last archived room restores its pinned grouping in the active view", async () => {
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({ _id: "active", name: "Active Room" }),
                makeRoom({
                    _id: "archived-pinned",
                    name: "Archived Pinned",
                    preferences: {
                        pinned: true,
                        muted: false,
                        archived: true,
                        markedUnread: false,
                    },
                }),
            ],
        });

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:sidebar.archived.entryAria", { count: 1 }),
            }),
        );
        await screen.findByRole("button", {
            name: i18n.t("chat:sidebar.archived.back"),
        });

        const menu = openMenuFor("Archived Pinned");
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.pin"),
            }),
        ).not.toBeInTheDocument();
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.unpin"),
            }),
        ).not.toBeInTheDocument();
        const unarchive = within(menu).getByRole("menuitem", {
            name: i18n.t("chat:sidebar.actions.unarchive"),
        });
        fireEvent.click(unarchive);

        await waitFor(() =>
            expect(actions.setRoomPreferences).toHaveBeenCalledWith(
                "archived-pinned",
                { archived: false },
            ),
        );
        await waitFor(() => expect(showToastMock).toHaveBeenCalledWith({
            type: "success",
            message: i18n.t("chat:sidebar.feedback.unarchiveSuccess"),
        }));

        const pinnedHeading = await screen.findByRole("heading", {
            name: i18n.t("chat:sidebar.sections.pinned"),
        });
        const pinnedSection = pinnedHeading.closest("section") as HTMLElement;
        expect(
            within(pinnedSection).getByText("Archived Pinned"),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", {
                name: i18n.t("chat:sidebar.archived.back"),
            }),
        ).not.toBeInTheDocument();
    });

    it("renders the archived empty state and back control", () => {
        const onBack = vi.fn();
        render(
            <ArchivedConversations
                rooms={[]}
                onBack={onBack}
                renderRow={() => null}
            />,
        );

        const back = screen.getByRole("button", {
            name: i18n.t("chat:sidebar.archived.back"),
        });
        expect(back).toHaveClass("min-h-11");
        expect(
            screen.getByText(i18n.t("chat:sidebar.archived.empty")),
        ).toBeInTheDocument();
        fireEvent.click(back);
        expect(onBack).toHaveBeenCalledTimes(1);
    });
});

describe("RoomList row menu and actions", () => {
    it("exposes an accessible 44px menu trigger sibling to the row open button without hover-only hiding", () => {
        const { onSelectRoom } = renderRoomList({
            rooms: [makeRoom({ _id: "r1", name: "Active Room" })],
            activeRoom: "r1",
        });

        const openButton = rowOpenButton("Active Room");
        const trigger = screen.getByRole("button", {
            name: i18n.t("chat:sidebar.actions.menuFor", {
                name: "Active Room",
            }),
        });
        expect(trigger).toHaveClass("min-h-11", "min-w-11");
        expect(trigger.className).not.toMatch(/\bhidden\b|\bopacity-0\b/);
        expect(trigger).toHaveAttribute("aria-haspopup", "menu");
        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(trigger).toHaveAttribute("aria-controls");
        expect(openButton.contains(trigger)).toBe(false);
        expect(openButton).toHaveAttribute("aria-current", "true");

        fireEvent.click(trigger);
        expect(trigger).toHaveAttribute("aria-expanded", "true");
        expect(onSelectRoom).not.toHaveBeenCalled();
        const menu = screen.getByRole("menu");
        expect(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.pin"),
            }),
        ).toBeInTheDocument();
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        ).not.toBeInTheDocument();
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:group.leaveGroup"),
            }),
        ).not.toBeInTheDocument();
        expect(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.deleteChat"),
            }),
        ).toHaveClass("min-h-11");

        fireEvent.keyDown(menu, { key: "Escape" });
        expect(trigger).toHaveFocus();
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("shows Mark as unread only for inactive rooms not already marked unread", () => {
        renderRoomList({
            rooms: [
                makeRoom({ _id: "inactive", name: "Inactive Room" }),
                makeRoom({
                    _id: "marked",
                    name: "Marked Room",
                    preferences: {
                        pinned: false,
                        muted: false,
                        archived: false,
                        markedUnread: true,
                    },
                }),
                makeRoom({
                    _id: "archived",
                    name: "Archived Room",
                    preferences: {
                        pinned: false,
                        muted: false,
                        archived: true,
                        markedUnread: false,
                    },
                }),
            ],
            activeRoom: "inactive",
        });

        let menu = openMenuFor("Inactive Room");
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        ).not.toBeInTheDocument();
        fireEvent.keyDown(menu, { key: "Escape" });

        menu = openMenuFor("Marked Room");
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        ).not.toBeInTheDocument();
        fireEvent.keyDown(menu, { key: "Escape" });

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:sidebar.archived.entryAria", { count: 1 }),
            }),
        );
        menu = openMenuFor("Archived Room");
        expect(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        ).toBeInTheDocument();
    });

    it("mirrors leave blocking rules with accessible disabled reasons and leaves enabled otherwise", () => {
        renderRoomList({
            rooms: [
                makeRoom({
                    _id: "sole",
                    name: "Sole Group",
                    type: "group",
                    createdBy: "me",
                    participants: [publicUser("me", "Me")],
                    admins: [publicUser("me", "Me")],
                }),
            ],
        });
        const menu = openMenuFor("Sole Group");
        const leave = within(menu).getByRole("menuitem", {
            name: i18n.t("chat:group.leaveGroup"),
        });
        expect(leave).not.toHaveAttribute("disabled");
        expect(leave).toHaveAttribute("aria-disabled", "true");
        expect(leave).toHaveAccessibleDescription(
            i18n.t("chat:group.soleMemberHint"),
        );
        fireEvent.click(leave);
        expect(leaveConversationMock).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        fireEvent.keyDown(menu, { key: "Escape" });

        screen.getByText("Sole Group");
        expect(
            screen.getByRole("button", {
                name: i18n.t("chat:sidebar.actions.menuFor", {
                    name: "Sole Group",
                }),
            }),
        ).toBeInTheDocument();
    });

    it("shows creator promote reason without another admin and enables leave otherwise", () => {
        renderRoomList({
            rooms: [
                makeRoom({
                    _id: "creator-no-admin",
                    name: "Creator Group",
                    type: "group",
                    createdBy: "me",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("other", "Other"),
                    ],
                    admins: [publicUser("me", "Me")],
                }),
            ],
        });

        const menu = openMenuFor("Creator Group");
        const leave = within(menu).getByRole("menuitem", {
            name: i18n.t("chat:group.leaveGroup"),
        });
        expect(leave).not.toHaveAttribute("disabled");
        expect(leave).toHaveAttribute("aria-disabled", "true");
        expect(leave).toHaveAccessibleDescription(
            i18n.t("chat:group.creatorPromoteHint"),
        );
        fireEvent.click(leave);
        expect(leaveConversationMock).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.deleteChat"),
            }),
        ).not.toBeInTheDocument();
    });

    it("opens group leave confirmation through keyboard navigation for enabled Leave", async () => {
        const user = userEvent.setup();
        renderRoomList({
            rooms: [
                makeRoom({
                    _id: "group",
                    name: "Study Group",
                    type: "group",
                    createdBy: "other",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("other", "Other"),
                    ],
                }),
            ],
        });

        const trigger = screen.getByRole("button", {
            name: i18n.t("chat:sidebar.actions.menuFor", {
                name: "Study Group",
            }),
        });
        trigger.focus();
        fireEvent.keyDown(trigger, { key: "ArrowUp" });

        const leave = screen.getByRole("menuitem", {
            name: i18n.t("chat:group.leaveGroup"),
        });
        expect(leave).toHaveFocus();
        expect(leave).not.toHaveAttribute("aria-disabled");

        await user.keyboard("{Enter}");
        expect(
            screen.getByRole("dialog", {
                name: i18n.t("chat:group.leaveConfirmTitle"),
            }),
        ).toBeInTheDocument();
        expect(leaveConversationMock).not.toHaveBeenCalled();
    });

    it("pins, mutes and marks unread through provider actions with localized feedback", async () => {
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({
                    _id: "r1",
                    name: "Conversation One",
                    unreadCount: 3,
                }),
                makeRoom({ _id: "r2", name: "Conversation Two" }),
            ],
            activeRoom: "r2",
        });

        let menu = openMenuFor("Conversation One");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.pin"),
            }),
        );
        await waitFor(() =>
            expect(actions.setRoomPreferences).toHaveBeenCalledWith("r1", {
                pinned: true,
            }),
        );
        await waitFor(() =>
            expect(
                screen.getByRole("heading", {
                    name: i18n.t("chat:sidebar.sections.pinned"),
                }),
            ).toBeInTheDocument(),
        );
        expect(showToastMock).toHaveBeenCalledWith({
            type: "success",
            message: i18n.t("chat:sidebar.feedback.pinSuccess"),
        });
        await waitFor(() =>
            expect(
                screen.getByRole("button", {
                    name: i18n.t("chat:sidebar.actions.menuFor", {
                        name: "Conversation One",
                    }),
                }),
            ).toHaveFocus(),
        );

        menu = openMenuFor("Conversation One");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.mute"),
            }),
        );
        await waitFor(() =>
            expect(actions.setRoomPreferences).toHaveBeenCalledWith("r1", {
                muted: true,
            }),
        );
        await waitFor(() =>
            expect(
                screen.getByRole("img", {
                    name: i18n.t("chat:sidebar.cues.muted"),
                }),
            ).toBeInTheDocument(),
        );
        expect(screen.getByText("3")).toBeInTheDocument();
        expect(actions.requestRoomRead).not.toHaveBeenCalled();

        menu = openMenuFor("Conversation One");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        );
        await waitFor(() =>
            expect(actions.markRoomUnread).toHaveBeenCalledWith("r1"),
        );
        expect(screen.getByText("3")).toBeInTheDocument();
        expect(showToastMock).toHaveBeenCalledWith({
            type: "success",
            message: i18n.t("chat:sidebar.feedback.markUnreadSuccess"),
        });

        menu = openMenuFor("Conversation One");
        expect(
            within(menu).queryByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        ).not.toBeInTheDocument();
    });

    it("renders the manual unread cue when a marked conversation has no unread counts", () => {
        renderRoomList({
            rooms: [
                makeRoom({
                    _id: "marked",
                    name: "Marked Room",
                    preferences: {
                        pinned: false,
                        muted: false,
                        archived: false,
                        markedUnread: true,
                    },
                }),
            ],
        });

        expect(
            screen.getByRole("img", {
                name: i18n.t("chat:sidebar.cues.manualUnread"),
            }),
        ).toBeInTheDocument();
    });

    it("archives without altering pinned or read state and restores pinned grouping on unarchive", async () => {
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({
                    _id: "pinned",
                    name: "Pinned Room",
                    preferences: {
                        pinned: true,
                        muted: false,
                        archived: false,
                        markedUnread: false,
                    },
                    unreadCount: 2,
                }),
                makeRoom({ _id: "other", name: "Other Room" }),
            ],
        });

        let menu = openMenuFor("Pinned Room");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.archive"),
            }),
        );
        await waitFor(() =>
            expect(actions.setRoomPreferences).toHaveBeenCalledWith("pinned", {
                archived: true,
            }),
        );
        expect(actions.requestRoomRead).not.toHaveBeenCalled();
        const archivedEntry = await screen.findByRole("button", {
            name: i18n.t("chat:sidebar.archived.entryAriaUnread", {
                count: 1,
            }),
        });
        fireEvent.click(archivedEntry);
        expect(
            screen.getByRole("img", {
                name: i18n.t("chat:sidebar.cues.pinned"),
            }),
        ).toBeInTheDocument();

        menu = openMenuFor("Pinned Room");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.unarchive"),
            }),
        );
        await waitFor(() =>
            expect(actions.setRoomPreferences).toHaveBeenCalledWith("pinned", {
                archived: false,
            }),
        );
        const pinnedHeading = await screen.findByRole("heading", {
            name: i18n.t("chat:sidebar.sections.pinned"),
        });
        expect(
            within(pinnedHeading.closest("section") as HTMLElement).getByText(
                "Pinned Room",
            ),
        ).toBeInTheDocument();
    });

    it("shows a localized mapped error when a preference action fails and does not move the room", async () => {
        const { actions } = renderRoomList({
            rooms: [makeRoom({ _id: "r1", name: "Failure Room" })],
        });
        actions.setRoomPreferences.mockResolvedValueOnce({
            ok: false,
            error: {
                response: {
                    data: { error: { code: "INTERNAL_SERVER_ERROR" } },
                },
            },
        });

        const menu = openMenuFor("Failure Room");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.pin"),
            }),
        );

        await waitFor(() =>
            expect(showToastMock).toHaveBeenCalledWith({
                type: "error",
                message: i18n.t("errors:INTERNAL_SERVER_ERROR"),
            }),
        );
        expect(
            screen.queryByRole("heading", {
                name: i18n.t("chat:sidebar.sections.pinned"),
            }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("Failure Room")).toBeInTheDocument();
        await waitFor(() =>
            expect(
                screen.getByRole("button", {
                    name: i18n.t("chat:sidebar.actions.menuFor", {
                        name: "Failure Room",
                    }),
                }),
            ).toHaveFocus(),
        );
    });

    it("uses a localized fallback instead of raw server prose for unknown action errors", async () => {
        const { actions } = renderRoomList({
            rooms: [makeRoom({ _id: "r1", name: "Safe Error Room" })],
        });
        actions.markRoomUnread.mockResolvedValueOnce({
            ok: false,
            error: {
                response: {
                    data: {
                        error: {
                            code: "UNKNOWN_CODE",
                            message: "Internal stack detail from server",
                        },
                    },
                },
            },
        });

        const menu = openMenuFor("Safe Error Room");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.markUnread"),
            }),
        );

        await waitFor(() =>
            expect(showToastMock).toHaveBeenCalledWith({
                type: "error",
                message: i18n.t("chat:sidebar.feedback.unreadError"),
            }),
        );
    });
});

describe("RoomList confirmations and removal", () => {
    it("confirms direct delete naming the other participant, disables duplicates while busy, removes on success and moves focus", async () => {
        let resolveDelete: ((value: { message: string }) => void) | null =
            null;
        deleteConversationMock.mockReturnValueOnce(
            new Promise<{ message: string }>((resolve) => {
                resolveDelete = resolve;
            }),
        );
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({
                    _id: "r1",
                    name: "Direct One",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("alice", "Alice"),
                    ],
                }),
                makeRoom({
                    _id: "r2",
                    name: "Direct Two",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("bob", "Bob"),
                    ],
                }),
            ],
            activeRoom: "r1",
        });

        const menu = openMenuFor("Alice");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.deleteChat"),
            }),
        );

        const dialog = screen.getByRole("dialog", {
            name: i18n.t("chat:sidebar.deleteChatTitle"),
        });
        expect(dialog).toHaveAccessibleDescription(
            i18n.t("chat:sidebar.deleteChatMessage", { name: "Alice" }),
        );
        const confirm = within(dialog).getByRole("button", {
            name: i18n.t("common:actions.delete"),
        });
        const cancel = within(dialog).getByRole("button", {
            name: i18n.t("common:actions.cancel"),
        });
        expect(confirm).toHaveClass("min-h-11");
        expect(cancel).toHaveClass("min-h-11");

        fireEvent.click(confirm);
        await waitFor(() =>
            expect(
                within(dialog).getByRole("button", {
                    name: i18n.t("chat:sidebar.deletingChat"),
                }),
            ).toBeDisabled(),
        );
        expect(cancel).toBeDisabled();
        fireEvent.click(
            within(dialog).getByRole("button", {
                name: i18n.t("chat:sidebar.deletingChat"),
            }),
        );
        expect(deleteConversationMock).toHaveBeenCalledTimes(1);
        expect(deleteConversationMock).toHaveBeenCalledWith("r1");
        expect(actions.removeRoom).not.toHaveBeenCalled();

        await act(async () => {
            resolveDelete?.({ message: "ok" });
        });

        await waitFor(() =>
            expect(
                screen.queryByRole("dialog", {
                    name: i18n.t("chat:sidebar.deleteChatTitle"),
                }),
            ).not.toBeInTheDocument(),
        );
        expect(actions.removeRoom).toHaveBeenCalledWith("r1");
        expect(showToastMock).toHaveBeenCalledWith({
            type: "success",
            message: i18n.t("chat:sidebar.feedback.deleteSuccess"),
        });
        expect(screen.queryByText("Alice")).not.toBeInTheDocument();
        await waitFor(() => expect(rowOpenButton("Bob")).toHaveFocus());
    });

    it("keeps the dialog and room on delete failure, maps the error and allows a retry", async () => {
        deleteConversationMock.mockRejectedValueOnce({
            response: {
                data: { error: { code: "FORBIDDEN" } },
            },
        });
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({
                    _id: "r1",
                    name: "Direct One",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("alice", "Alice"),
                    ],
                }),
            ],
        });

        const menu = openMenuFor("Alice");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:sidebar.actions.deleteChat"),
            }),
        );
        const dialog = screen.getByRole("dialog", {
            name: i18n.t("chat:sidebar.deleteChatTitle"),
        });
        fireEvent.click(
            within(dialog).getByRole("button", {
                name: i18n.t("common:actions.delete"),
            }),
        );

        await waitFor(() =>
            expect(showToastMock).toHaveBeenCalledWith({
                type: "error",
                message: i18n.t("errors:FORBIDDEN"),
            }),
        );
        expect(dialog).toBeInTheDocument();
        expect(screen.getByText("Alice")).toBeInTheDocument();
        expect(actions.removeRoom).not.toHaveBeenCalled();
        const retry = within(dialog).getByRole("button", {
            name: i18n.t("common:actions.delete"),
        });
        expect(retry).toBeEnabled();
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

        fireEvent.click(retry);
        await waitFor(() =>
            expect(
                screen.queryByRole("dialog", {
                    name: i18n.t("chat:sidebar.deleteChatTitle"),
                }),
            ).not.toBeInTheDocument(),
        );
        expect(actions.removeRoom).toHaveBeenCalledWith("r1");
    });

    it("confirms group leave and returns to active view with heading focus when the last archived room is left", async () => {
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({ _id: "active", name: "Active Room" }),
                makeRoom({
                    _id: "group-archived",
                    name: "Study Group",
                    type: "group",
                    createdBy: "other",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("other", "Other"),
                    ],
                    preferences: {
                        pinned: false,
                        muted: false,
                        archived: true,
                        markedUnread: false,
                    },
                }),
            ],
        });

        fireEvent.click(
            screen.getByRole("button", {
                name: i18n.t("chat:sidebar.archived.entryAria", { count: 1 }),
            }),
        );
        const menu = openMenuFor("Study Group");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:group.leaveGroup"),
            }),
        );

        const dialog = screen.getByRole("dialog", {
            name: i18n.t("chat:group.leaveConfirmTitle"),
        });
        expect(dialog).toHaveAccessibleDescription(
            i18n.t("chat:sidebar.leaveConfirmMessage", {
                name: "Study Group",
            }),
        );
        fireEvent.click(
            within(dialog).getByRole("button", {
                name: i18n.t("chat:group.leave"),
            }),
        );

        await waitFor(() =>
            expect(leaveConversationMock).toHaveBeenCalledWith(
                "group-archived",
            ),
        );
        await waitFor(() =>
            expect(actions.removeRoom).toHaveBeenCalledWith("group-archived"),
        );
        expect(showToastMock).toHaveBeenCalledWith({
            type: "success",
            message: i18n.t("chat:sidebar.feedback.leaveSuccess"),
        });
        await waitFor(() =>
            expect(
                screen.getByRole("heading", {
                    name: i18n.t("chat:sidebar.sections.recent"),
                }),
            ).toBeInTheDocument(),
        );
        await waitFor(() =>
            expect(
                screen.getByRole("heading", {
                    name: i18n.t("chat:sidebar.title"),
                }),
            ).toHaveFocus(),
        );
    });

    it("keeps the group and dialog usable when leave fails with a mapped error", async () => {
        leaveConversationMock.mockRejectedValueOnce({
            response: {
                data: {
                    error: {
                        code: "BAD_REQUEST",
                        message: "raw server detail",
                    },
                },
            },
        });
        const { actions } = renderRoomList({
            rooms: [
                makeRoom({
                    _id: "group",
                    name: "Study Group",
                    type: "group",
                    createdBy: "other",
                    participants: [
                        publicUser("me", "Me"),
                        publicUser("other", "Other"),
                    ],
                }),
            ],
        });

        const menu = openMenuFor("Study Group");
        fireEvent.click(
            within(menu).getByRole("menuitem", {
                name: i18n.t("chat:group.leaveGroup"),
            }),
        );
        const dialog = screen.getByRole("dialog", {
            name: i18n.t("chat:group.leaveConfirmTitle"),
        });
        fireEvent.click(
            within(dialog).getByRole("button", {
                name: i18n.t("chat:group.leave"),
            }),
        );

        await waitFor(() =>
            expect(showToastMock).toHaveBeenCalledWith({
                type: "error",
                message: i18n.t("errors:BAD_REQUEST"),
            }),
        );
        expect(screen.getByText("Study Group")).toBeInTheDocument();
        expect(actions.removeRoom).not.toHaveBeenCalled();
        expect(dialog).toBeInTheDocument();
        expect(
            within(dialog).getByRole("button", {
                name: i18n.t("chat:group.leave"),
            }),
        ).toBeEnabled();
    });
});
