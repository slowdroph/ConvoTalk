import { describe, expect, it } from "vitest";
import { mergeFetchedMessages } from "../../../features/chat/utils/mergeMessages";
import type { Message } from "../../../types";

function makeMessage(
    id: string,
    createdAt: string,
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
        createdAt,
        ...overrides,
    };
}

describe("mergeFetchedMessages", () => {
    it("preserva mensagens otimistas pendentes e com falha", () => {
        const server = [makeMessage("m1", "2026-06-17T10:00:00.000Z")];
        const local = [
            makeMessage("m1", "2026-06-17T10:00:00.000Z", {
                content: "antiga",
            }),
            makeMessage("temp-1", "2026-06-17T10:01:00.000Z", {
                status: "pending",
                clientMessageId: "c1",
            }),
            makeMessage("temp-2", "2026-06-17T10:02:00.000Z", {
                status: "failed",
                clientMessageId: "c2",
            }),
        ];

        const merged = mergeFetchedMessages(server, local);

        expect(merged.map((message) => message._id)).toEqual([
            "m1",
            "temp-1",
            "temp-2",
        ]);
        expect(merged[0].content).toBe("Mensagem m1");
        expect(merged[1].status).toBe("pending");
        expect(merged[2].status).toBe("failed");
    });

    it("substitui a mensagem otimista confirmada pelo servidor", () => {
        const server = [
            makeMessage("m1", "2026-06-17T10:00:00.000Z"),
            makeMessage("m2", "2026-06-17T10:01:00.000Z", {
                clientMessageId: "c1",
                status: "sent",
            }),
        ];
        const local = [
            makeMessage("m1", "2026-06-17T10:00:00.000Z"),
            makeMessage("temp-c1", "2026-06-17T10:01:00.000Z", {
                clientMessageId: "c1",
                status: "pending",
            }),
        ];

        const merged = mergeFetchedMessages(server, local);

        expect(merged.map((message) => message._id)).toEqual(["m1", "m2"]);
        expect(merged.some((message) => message._id === "temp-c1")).toBe(false);
    });

    it("mantém mensagens mais antigas já carregadas fora da página atual", () => {
        const server = [
            makeMessage("m3", "2026-06-17T10:02:00.000Z"),
            makeMessage("m4", "2026-06-17T10:03:00.000Z"),
        ];
        const local = [
            makeMessage("m1", "2026-06-17T10:00:00.000Z"),
            makeMessage("m2", "2026-06-17T10:01:00.000Z"),
            makeMessage("m3", "2026-06-17T10:02:00.000Z"),
        ];

        const merged = mergeFetchedMessages(server, local);

        expect(merged.map((message) => message._id)).toEqual([
            "m1",
            "m2",
            "m3",
            "m4",
        ]);
    });

    it("deduplica ids repetidos e ordena por data de criação", () => {
        const messages = mergeFetchedMessages(
            [
                makeMessage("m2", "2026-06-17T10:01:00.000Z"),
                makeMessage("m2", "2026-06-17T10:01:00.000Z"),
            ],
            [
                makeMessage("m3", "2026-06-17T10:02:00.000Z"),
                makeMessage("m1", "2026-06-17T10:00:00.000Z"),
                makeMessage("m1", "2026-06-17T10:00:00.000Z"),
            ],
        );

        expect(messages.map((message) => message._id)).toEqual([
            "m1",
            "m2",
            "m3",
        ]);
    });
});
