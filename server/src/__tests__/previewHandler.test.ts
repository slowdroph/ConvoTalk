import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, type Socket as ClientSocket } from "socket.io-client";
import type { AddressInfo } from "net";
import previewHandler from "../socket/previewHandler";

let httpServer: Server;
let ioServer: SocketIOServer;
let port: number;
const clients: ClientSocket[] = [];
const histories = new WeakMap<
    ClientSocket,
    Promise<{ messages: { content: string; name: string }[]; online: number }>
>();

function connect(auth: Record<string, unknown> = {}): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
        const client = ioc(`http://localhost:${port}/preview`, {
            transports: ["websocket"],
            auth,
            forceNew: true,
        });
        clients.push(client);
        histories.set(
            client,
            new Promise((res) => {
                client.once("preview:history", res);
            }),
        );
        client.once("connect", () => resolve(client));
        client.once("connect_error", reject);
    });
}

function history(client: ClientSocket) {
    return histories.get(client)!;
}

function waitFor<T>(client: ClientSocket, event: string): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(
            () => reject(new Error(`timeout waiting for ${event}`)),
            3000,
        );
        client.once(event, (payload: T) => {
            clearTimeout(timer);
            resolve(payload);
        });
    });
}

function sendMessage(
    client: ClientSocket,
    content: unknown,
): Promise<{ error?: string }> {
    return new Promise((resolve) => {
        client.emit("preview:message", { content }, resolve);
    });
}

beforeAll(async () => {
    httpServer = createServer();
    ioServer = new SocketIOServer(httpServer, { transports: ["websocket"] });
    previewHandler(ioServer);
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    port = (httpServer.address() as AddressInfo).port;
});

afterAll(async () => {
    clients.forEach((client) => client.disconnect());
    await new Promise<void>((resolve) => ioServer.close(() => resolve()));
});

describe("previewHandler", () => {
    it("entrega histórico, presença e mensagens válidas sanitizadas", async () => {
        const alice = await connect({ name: "  Ana  " });
        const initial = await history(alice);
        expect(initial.online).toBe(1);

        const bob = await connect({ name: "   " });
        const bobWelcome = await history(bob);
        expect(bobWelcome.online).toBe(2);

        const messagePromise = waitFor<{
            content: string;
            name: string;
        }>(alice, "preview:message");
        await expect(sendMessage(bob, "  Olá mundo  ")).resolves.toEqual({});
        const message = await messagePromise;
        expect(message).toMatchObject({
            content: "Olá mundo",
            name: "Visitante",
        });
        const observer = await connect();
        const received = await history(observer);
        expect(received.messages).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ content: "Olá mundo" }),
            ]),
        );
    });

    it("rejeita conteúdo vazio, longo ou de tipo inválido", async () => {
        const client = await connect({ name: "Ana" });
        await history(client);
        expect((await sendMessage(client, "   ")).error).toBeTruthy();
        expect((await sendMessage(client, "x".repeat(141))).error).toBeTruthy();
        expect((await sendMessage(client, 123)).error).toBeTruthy();
    });

    it("propaga digitação sanitizada", async () => {
        const alice = await connect();
        await history(alice);
        const bob = await connect();
        await history(bob);

        const typing = waitFor<{ name: string; isTyping: boolean }>(
            alice,
            "preview:typing",
        );
        bob.emit("preview:typing", { name: " Bob ", isTyping: true });
        await expect(typing).resolves.toEqual({
            name: "Bob",
            isTyping: true,
        });
    });

    it("aplica rate limit por socket", async () => {
        const client = await connect({ name: "Spam" });
        await history(client);

        let last: { error?: string } = {};
        for (let i = 0; i < 13; i++) {
            last = await sendMessage(client, `msg ${i}`);
        }
        expect(last.error).toContain("quickly");
    });

    it("limita histórico a 50 mensagens e atualiza presença ao desconectar", async () => {
        const senders = await Promise.all(
            Array.from({ length: 5 }, (_, i) => connect({ name: `S${i}` })),
        );
        await Promise.all(senders.map((sender) => history(sender)));
        for (let s = 0; s < senders.length; s++) {
            for (let i = 0; i < 12; i++) {
                expect(await sendMessage(senders[s], `s${s}-${i}`)).toEqual({});
            }
        }

        const observer = await connect();
        const received = await history(observer);
        expect(received.messages.length).toBe(50);
        expect(received.messages[received.messages.length - 1].content).toBe(
            "s4-11",
        );

        const onlineAfter = waitFor<number>(observer, "preview:online");
        senders[0].disconnect();
        expect(await onlineAfter).toBeGreaterThanOrEqual(1);
    });
});
