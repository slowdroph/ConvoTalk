import { describe, it, expect, vi } from "vitest";

const mock = vi.hoisted(() => {
    class MockPDFDocument {
        static instances: MockPDFDocument[] = [];
        y = 0;
        page = {
            width: 595,
            height: 842,
            margins: { left: 48, right: 48, top: 48, bottom: 48 },
        };
        textCalls: string[] = [];
        listeners: Record<string, Array<(...args: any[]) => void>> = {};

        constructor() {
            MockPDFDocument.instances.push(this);
        }

        on(event: string, listener: (...args: any[]) => void) {
            (this.listeners[event] ??= []).push(listener);
            return this;
        }

        emit(event: string, ...args: any[]) {
            for (const listener of this.listeners[event] ?? []) listener(...args);
            return true;
        }

        openImage(_src: Buffer) {
            return { width: 1, height: 1 };
        }

        widthOfString(value: string) {
            return value.length * 10;
        }

        font() {
            return this;
        }

        fontSize() {
            return this;
        }

        fillColor() {
            return this;
        }

        text(value: string) {
            this.textCalls.push(value);
            return this;
        }

        rect() {
            return this;
        }

        fill() {
            return this;
        }

        moveDown(multiplier = 1) {
            this.y += 12 * multiplier;
            return this;
        }

        moveTo() {
            return this;
        }

        lineTo() {
            return this;
        }

        lineWidth() {
            return this;
        }

        strokeColor() {
            return this;
        }

        stroke() {
            return this;
        }

        roundedRect() {
            return this;
        }

        image() {
            return this;
        }

        addPage() {
            this.y = 90;
            return this;
        }

        end() {
            this.emit("data", Buffer.from(""));
            this.emit("end");
        }
    }

    return { MockPDFDocument };
});

vi.mock("pdfkit", () => ({ default: mock.MockPDFDocument }));

import { generateConversationPdf } from "../services/export";

describe("export PDF labels", () => {
    it("uses English labels, pluralization, and en-US date", async () => {
        mock.MockPDFDocument.instances.length = 0;
        const pngDataUri =
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CY=";

        await generateConversationPdf({
            roomTitle: "Equipe",
            participantsLabel: "2 participants: Ana, Bruno",
            exportedAt: new Date("2024-01-01T12:00:00.000Z"),
            messages: [
                {
                    senderName: "Ana",
                    content: "Olá pessoal!",
                    createdAt: new Date("2024-01-01T12:00:01.000Z"),
                    deleted: false,
                },
                {
                    senderName: "Bruno",
                    content: "",
                    createdAt: new Date("2024-01-01T12:00:20.000Z"),
                    deleted: true,
                },
                {
                    senderName: "Ana",
                    content: Array.from(
                        { length: 400 },
                        (_, i) => `palavra${i}`,
                    ).join(" "),
                    createdAt: new Date("2024-01-01T12:00:30.000Z"),
                    deleted: false,
                    attachments: [
                        {
                            url: pngDataUri,
                            filename: "foto.png",
                            mimetype: "image/png",
                            size: 70,
                        },
                    ],
                },
            ],
        });

        const doc = mock.MockPDFDocument.instances[mock.MockPDFDocument.instances.length - 1]!;
        expect(
            doc.textCalls.some((line: string) =>
                /^Exported on \d{2}\/\d{2}\/2024, \d{2}:\d{2} [AP]M$/.test(line),
            ),
        ).toBe(true);
        expect(doc.textCalls).toContain("3 messages");
        expect(doc.textCalls).toContain("Attachment: foto.png");
        expect(doc.textCalls).toContain("(deleted message)");
        expect(doc.textCalls).toContain("(continued)");
    });

    it("uses singular message count", async () => {
        mock.MockPDFDocument.instances.length = 0;

        await generateConversationPdf({
            roomTitle: "Um",
            participantsLabel: "1 participant: Ana",
            exportedAt: new Date("2024-01-01T12:00:00.000Z"),
            messages: [
                {
                    senderName: "Ana",
                    content: "Olá",
                    createdAt: new Date("2024-01-01T12:00:01.000Z"),
                    deleted: false,
                },
            ],
        });

        const doc = mock.MockPDFDocument.instances[mock.MockPDFDocument.instances.length - 1]!;
        expect(doc.textCalls).toContain("1 message");
    });
});
