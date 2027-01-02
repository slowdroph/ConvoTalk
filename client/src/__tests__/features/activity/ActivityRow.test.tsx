import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ActivityRow from "../../../features/activity/components/ActivityRow";
import i18n from "../../../i18n";
import { formatDate } from "../../../i18n/formatters";
import type { ActivityItemPayload } from "../../../types";

function makeItem(
    overrides: Partial<ActivityItemPayload> = {},
): ActivityItemPayload {
    return {
        id: "a1",
        type: "mention",
        createdAt: "2026-01-02T10:00:00.000Z",
        readAt: null,
        actor: {
            _id: "u1",
            name: "Ana",
            publicId: "ANA",
            avatar: "",
        },
        room: {
            id: "r1",
            type: "group",
            name: "Equipe",
            avatar: "",
        },
        preview: "Mensagem de teste",
        target: { kind: "message", roomId: "r1", messageId: "m1" },
        ...overrides,
    };
}

function renderRow(
    item: ActivityItemPayload,
    onActivate = vi.fn(),
) {
    render(
        <MemoryRouter>
            <ul>
                <ActivityRow item={item} onActivate={onActivate} />
            </ul>
        </MemoryRouter>,
    );
    return { onActivate };
}

beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
});

describe("ActivityRow", () => {
    it("renders one whole-row link with avatar, icon, sentence, context, preview, accessible timestamp and hidden unread text", () => {
        const item = makeItem();
        const { onActivate } = renderRow(item);
        const link = screen.getByRole("link");

        expect(screen.getAllByRole("link")).toHaveLength(1);
        expect(link).toHaveAttribute("href", "/chat/r1?message=m1");
        expect(link).toHaveAttribute("data-read", "false");
        expect(link).toHaveClass("min-h-11");
        expect(within(link).queryByRole("button")).not.toBeInTheDocument();
        expect(within(link).getByText("Mensagem de teste")).toHaveClass(
            "line-clamp-2",
        );
        expect(
            within(link).getByText("Ana mentioned you in Equipe"),
        ).toBeInTheDocument();
        expect(within(link).getByText("Group")).toBeInTheDocument();
        expect(within(link).getByText("Unread")).toHaveClass("sr-only");
        expect(link).toHaveAccessibleName(/Ana mentioned you in Equipe/);
        expect(link).toHaveAccessibleName(/Unread/);

        const avatar = link.querySelector('[aria-hidden="true"].relative');
        expect(avatar).not.toBeNull();

        const time = link.querySelector("time");
        expect(time).not.toBeNull();
        expect(time).toHaveAttribute("dateTime", item.createdAt);
        const exactTime = formatDate(item.createdAt, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
        expect(time).toHaveAttribute("title", exactTime);
        expect(time).toHaveTextContent(exactTime);

        fireEvent.click(link);
        expect(onActivate).toHaveBeenCalledWith(item);
    });

    it("styles read rows with non-color cues and hidden read text", () => {
        const item = makeItem({
            readAt: "2026-01-02T10:05:00.000Z",
        });
        renderRow(item);
        const link = screen.getByRole("link");

        expect(link).toHaveAttribute("data-read", "true");
        expect(within(link).getByText("Read")).toHaveClass("sr-only");
        expect(
            within(link).getByText("Ana mentioned you in Equipe"),
        ).toHaveClass("font-normal");
        expect(link.querySelector("svg")).not.toBeNull();
        expect(link).not.toHaveTextContent("Unread");
    });

    it("resolves every activity type to its localized sentence and target URL", () => {
        const items: ActivityItemPayload[] = [
            makeItem({
                id: "reply",
                type: "reply",
                target: { kind: "message", roomId: "r2", messageId: "m2" },
            }),
            makeItem({
                id: "friend",
                type: "friend_request",
                room: null,
                target: { kind: "friends", tab: "incoming" },
            }),
            makeItem({
                id: "friend-none",
                type: "friend_request",
                room: null,
                target: { kind: "friends", tab: null },
            }),
            makeItem({
                id: "group",
                type: "group_added",
                room: {
                    id: "r3",
                    type: "group",
                    name: "Time",
                    avatar: "",
                },
                target: { kind: "room", roomId: "r3" },
            }),
            makeItem({
                id: "missed",
                type: "missed_call",
                callType: "video",
                room: {
                    id: "r4",
                    type: "direct",
                    name: "Bruno",
                    avatar: "",
                },
                target: { kind: "room", roomId: "r4" },
            }),
        ];

        render(
            <MemoryRouter>
                <ul>
                    {items.map((item) => (
                        <ActivityRow
                            key={item.id}
                            item={item}
                            onActivate={vi.fn()}
                        />
                    ))}
                </ul>
            </MemoryRouter>,
        );

        const links = screen.getAllByRole("link");
        expect(links.map((link) => link.getAttribute("href"))).toEqual([
            "/chat/r2?message=m2",
            "/friends?tab=incoming",
            "/friends",
            "/chat/r3",
            "/chat/r4",
        ]);
        expect(
            screen.getByText("Ana replied to your message in Equipe"),
        ).toBeInTheDocument();
        expect(
            screen.getAllByText("Ana sent you a friend request"),
        ).toHaveLength(2);
        expect(
            screen.getByText("Ana added you to Time"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Ana missed a video call"),
        ).toBeInTheDocument();
        expect(screen.getByText("Video call")).toBeInTheDocument();
    });
});
