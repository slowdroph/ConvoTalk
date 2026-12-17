import { describe, expect, it } from "vitest";
import {
    GROUP_WINDOW_MS,
    buildMessageRows,
    formatMessageDateLabel,
    getDateLabelKind,
    getLocalDayKey,
    isGroupableMessage,
    type MessageRow,
} from "../../../features/chat/utils/messageRows";
import type { Message } from "../../../types";

function makeMessage(
    id: string,
    createdAt: Date,
    overrides: Partial<Message> = {},
): Message {
    return {
        _id: id,
        sender: {
            _id: "author-1",
            name: "Ana",
            publicId: "ANA1",
            avatar: "",
        },
        content: `Mensagem ${id}`,
        type: "text",
        room: "room-1",
        deleted: false,
        edited: false,
        reactions: {},
        createdAt: createdAt.toISOString(),
        ...overrides,
    };
}

function messageRows(
    messages: Message[],
): MessageRow[] {
    return buildMessageRows(messages).filter(
        (row): row is MessageRow => row.kind === "message",
    );
}

describe("messageRows", () => {
    const now = new Date(2026, 5, 17, 12, 0, 0);

    it("identifica hoje, ontem e datas anteriores no fuso local", () => {
        const today = new Date(2026, 5, 17, 9, 0, 0);
        const yesterday = new Date(2026, 5, 16, 23, 30, 0);
        const older = new Date(2026, 5, 15, 8, 0, 0);

        expect(getDateLabelKind(today, now)).toBe("today");
        expect(getDateLabelKind(yesterday, now)).toBe("yesterday");
        expect(getDateLabelKind(older, now)).toBe("date");
        expect(getLocalDayKey(today)).toBe("2026-06-17");
    });

    it("formata datas usando o locale e os rótulos localizados", () => {
        const labels = {
            locale: "pt-BR",
            today: "Hoje",
            yesterday: "Ontem",
        };
        expect(
            formatMessageDateLabel(new Date(2026, 5, 17, 9), now, labels),
        ).toBe("Hoje");
        expect(
            formatMessageDateLabel(new Date(2026, 5, 16, 9), now, labels),
        ).toBe("Ontem");

        const older = new Date(2026, 5, 15, 8);
        const expected = new Intl.DateTimeFormat("pt-BR", {
            day: "numeric",
            month: "long",
            year: "numeric",
        }).format(older);
        expect(formatMessageDateLabel(older, now, labels)).toBe(expected);
    });

    it("gera separadores de data e agrupa mensagens consecutivas do mesmo autor", () => {
        const base = new Date(2026, 5, 17, 10, 0, 0);
        const messages = [
            makeMessage("m1", base),
            makeMessage(
                "m2",
                new Date(base.getTime() + 2 * 60 * 1000),
            ),
            makeMessage(
                "m3",
                new Date(base.getTime() + GROUP_WINDOW_MS),
            ),
        ];

        const rows = buildMessageRows(messages, now);
        expect(rows.map((row) => row.kind)).toEqual([
            "date",
            "message",
            "message",
            "message",
        ]);
        const dateRow = rows[0];
        expect(dateRow.kind).toBe("date");
        if (dateRow.kind === "date") {
            expect(dateRow.labelKind).toBe("today");
            expect(dateRow.key).toBe("date:2026-06-17");
        }

        const bubbles = rows.filter(
            (row): row is MessageRow => row.kind === "message",
        );
        expect(bubbles.map((row) => row.groupPosition)).toEqual([
            "first",
            "middle",
            "last",
        ]);
        expect(bubbles.map((row) => row.showHeader)).toEqual([
            true,
            false,
            false,
        ]);
        expect(bubbles.map((row) => row.showTime)).toEqual([
            false,
            false,
            true,
        ]);
        expect(bubbles.map((row) => row.isLastInGroup)).toEqual([
            false,
            false,
            true,
        ]);
    });

    it("quebra o grupo após o limite de tempo, troca de autor ou de dia", () => {
        const base = new Date(2026, 5, 17, 23, 57, 0);
        const messages = [
            makeMessage("m1", base),
            makeMessage(
                "m2",
                new Date(base.getTime() + GROUP_WINDOW_MS + 1),
            ),
            makeMessage(
                "m3",
                new Date(base.getTime() + GROUP_WINDOW_MS + 2000),
                {
                    sender: {
                        _id: "author-2",
                        name: "Bia",
                        publicId: "BIA1",
                        avatar: "",
                    },
                },
            ),
            makeMessage(
                "m4",
                new Date(2026, 5, 18, 0, 1, 0),
                {
                    sender: {
                        _id: "author-2",
                        name: "Bia",
                        publicId: "BIA1",
                        avatar: "",
                    },
                },
            ),
        ];

        const rows = buildMessageRows(messages, now);
        const dateRows = rows.filter((row) => row.kind === "date");
        expect(dateRows.map((row) => row.key)).toEqual([
            "date:2026-06-17",
            "date:2026-06-18",
        ]);
        expect(
            messageRows(messages).map((row) => row.groupPosition),
        ).toEqual(["single", "single", "single", "single"]);
    });

    it("mantém mensagens especiais isoladas sem agrupamento", () => {
        const base = new Date(2026, 5, 17, 10, 0, 0);
        const breakerOverrides: Partial<Message>[] = [
            { type: "system" },
            { deleted: true },
            {
                attachments: [
                    {
                        url: "/file.png",
                        filename: "file.png",
                        mimetype: "image/png",
                        size: 10,
                    },
                ],
            },
            {
                parentMessage: {
                    _id: "parent",
                    sender: {
                        _id: "author-2",
                        name: "Bia",
                        publicId: "BIA1",
                    },
                    content: "Original",
                },
            },
            { status: "pending" },
            { status: "failed" },
        ];

        for (const [index, overrides] of breakerOverrides.entries()) {
            const breaker = makeMessage(`breaker-${index}`, base, overrides);
            expect(isGroupableMessage(breaker)).toBe(false);

            const before = makeMessage(`before-${index}`, base);
            const after = makeMessage(
                `after-${index}`,
                new Date(base.getTime() + 1000),
            );
            const rows = messageRows([before, breaker, after]);
            expect(rows.map((row) => row.groupPosition)).toEqual([
                "single",
                "single",
                "single",
            ]);
        }
    });

    it("trata uma única mensagem como grupo completo", () => {
        const rows = messageRows([
            makeMessage("only", new Date(2026, 5, 17, 10, 0, 0)),
        ]);
        expect(rows).toHaveLength(1);
        expect(rows[0].groupPosition).toBe("single");
        expect(rows[0].showHeader).toBe(true);
        expect(rows[0].showTime).toBe(true);
        expect(rows[0].isLastInGroup).toBe(true);
    });
});
