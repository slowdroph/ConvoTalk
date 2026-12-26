import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import { AddressInfo } from "net";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import socketHandler from "../socket/socketHandler";
import { socketAuth } from "../middleware/socketAuth";
import { signAccessToken } from "../services/token";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

let httpServer: ReturnType<typeof createServer>;
let ioServer: SocketIOServer;
let port: number;

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function connectClient(userId: string): Promise<ClientSocket> {
    return new Promise((resolve) => {
        const token = signAccessToken(userId, "session-test");
        const client = ioc(`http://localhost:${port}`, {
            transports: ["websocket"],
            auth: { token },
        });
        client.on("connect", () => resolve(client));
    });
}

async function joinRoom(client: ClientSocket, roomId: string): Promise<void> {
    await new Promise((r) => setTimeout(r, 300));
    client.emit("join", roomId);
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
        const sockets = ioServer.sockets.adapter.rooms.get(roomId);
        if (sockets && client.id && sockets.has(client.id)) return;
        await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(`sala ${roomId} não ingressada`);
}

function waitFor(client: ClientSocket, event: string, timeoutMs = 3000): Promise<unknown> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(
            () => reject(new Error(`timeout aguardando ${event}`)),
            timeoutMs,
        );
        client.once(event, (payload) => {
            clearTimeout(timer);
            resolve(payload);
        });
    });
}

function emitReaction(
    client: ClientSocket,
    roomId: string,
    messageId: string,
    emoji: string,
): Promise<string | undefined> {
    return new Promise((resolve) => {
        client.emit(
            "toggle_reaction",
            { roomId, messageId, emoji },
            (res: { error?: string }) => resolve(res?.error),
        );
    });
}

function reactionUsers(
    reactions: Record<string, unknown[]> | undefined,
    emoji: string,
): string[] {
    return ((reactions?.[emoji] ?? []) as { toString(): string }[]).map(
        (id) => id.toString(),
    );
}

beforeAll(async () => {
    await startTestDb();
    httpServer = createServer();
    ioServer = new SocketIOServer(httpServer, {
        transports: ["websocket"],
    });
    ioServer.use(socketAuth);
    socketHandler(ioServer);
    await new Promise<void>((resolve) => {
        httpServer.listen(0, resolve);
    });
    port = (httpServer.address() as AddressInfo).port;
});

afterAll(async () => {
    ioServer.close();
    httpServer.close();
    await stopTestDb();
});

beforeEach(async () => {
    await clearTestDb();
});

describe("socket handlers", () => {
    it("rejeita conexão sem token", async () => {
        await expect(
            new Promise<void>((resolve, reject) => {
                const client = ioc(`http://localhost:${port}`, {
                    transports: ["websocket"],
                });
                client.on("connect_error", () => {
                    client.close();
                    resolve();
                });
                setTimeout(() => reject(new Error("deveria rejeitar")), 2000);
            }),
        ).resolves.toBeUndefined();
    });

    it("rejeita envio de mensagem por não participante", async () => {
        const owner = await createUser("Owner", "owner-s@test.com");
        const outsider = await createUser("Outsider", "outsider-s@test.com");
        const room = await Room.create({
            type: "group",
            name: "Privada",
            participants: [owner._id],
        });
        const outsiderRoom = await Room.create({
            type: "group",
            name: "Outra",
            participants: [outsider._id],
        });
        const client = await connectClient(outsider._id.toString());
        await joinRoom(client, outsiderRoom._id.toString());

        const ackError = await new Promise<string | undefined>((resolve) => {
            client.emit(
                "message",
                {
                    roomId: room._id.toString(),
                    content: "invasão",
                    attachments: [],
                },
                (res: { error?: string }) => resolve(res?.error),
            );
        });

        expect(ackError).toBe("You are not a member of this conversation.");
        expect(await Message.countDocuments({ room: room._id })).toBe(0);
        client.close();
    });

    it("impede que não autor edite a mensagem", async () => {
        const alice = await createUser("Alice", "alice-edit@test.com");
        const bob = await createUser("Bob", "bob-edit@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "original",
        });
        const clientBob = await connectClient(bob._id.toString());
        await joinRoom(clientBob, room._id.toString());

        const ackError = await new Promise<string | undefined>((resolve) => {
            clientBob.emit(
                "edit_message",
                {
                    messageId: message._id.toString(),
                    roomId: room._id.toString(),
                    content: "alterada",
                },
                (res: { error?: string }) => resolve(res?.error),
            );
        });

        expect(ackError).toBe("You are not the author of this message.");
        const stored = await Message.findById(message._id).lean();
        expect(stored?.content).toBe("original");
        expect(stored?.edited).toBe(false);
        clientBob.close();
    });

    it("persiste mensagem e a transmite para os participantes", async () => {
        const alice = await createUser("Alice", "alice-s@test.com");
        const bob = await createUser("Bob", "bob-s@test.com");
        const room = await Room.create({
            type: "group",
            name: "Testes",
            participants: [alice._id, bob._id],
        });

        const clientAlice = await connectClient(alice._id.toString());
        const clientBob = await connectClient(bob._id.toString());

        await joinRoom(clientAlice, room._id.toString());
        await joinRoom(clientBob, room._id.toString());

        const receivedPromise = waitFor(clientBob, "message");
        const ackPromise = new Promise<void>((resolve) => {
            clientAlice.emit(
                "message",
                { roomId: room._id.toString(), content: "Olá Bob!", attachments: [] },
                () => resolve(),
            );
        });

        await Promise.all([ackPromise]);
        const received = (await receivedPromise) as {
            content: string;
            room: string;
        };
        expect(received.content).toBe("Olá Bob!");
        expect(received.room).toBe(room._id.toString());

        const persisted = await Message.findOne({
            room: room._id,
            content: "Olá Bob!",
        }).lean();
        expect(persisted?.content).toBe("Olá Bob!");

        clientAlice.close();
        clientBob.close();
    });

    it("cria resposta com parentMessage persistido", async () => {
        const alice = await createUser("Alice2", "alice2-s@test.com");
        const bob = await createUser("Bob2", "bob2-s@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const parent = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "mensagem original",
        });

        const clientAlice = await connectClient(alice._id.toString());
        const clientBob = await connectClient(bob._id.toString());
        await joinRoom(clientAlice, room._id.toString());
        await joinRoom(clientBob, room._id.toString());

        const receivedPromise = waitFor(clientBob, "thread_reply");
        await new Promise<void>((resolve) => {
            clientAlice.emit(
                "reply",
                {
                    roomId: room._id.toString(),
                    parentId: parent._id.toString(),
                    content: "resposta",
                    attachments: [],
                },
                () => resolve(),
            );
        });

        const received = (await receivedPromise) as {
            parentId?: string;
            message?: { parentMessage?: { _id: string } | string };
        };
        expect(received.parentId).toBe(parent._id.toString());
        const parentMessage = received.message?.parentMessage as
            | { _id: string }
            | string
            | undefined;
        const parentIdValue =
            typeof parentMessage === "string"
                ? parentMessage
                : parentMessage?._id;
        expect(parentIdValue).toBe(parent._id.toString());

        const persisted = await Message.findOne({
            room: room._id,
            parentMessage: parent._id,
        }).lean();
        expect(persisted?.parentMessage?.toString()).toBe(
            parent._id.toString(),
        );

        clientAlice.close();
        clientBob.close();
    });

    it("bloqueia envio em DM quando há bloqueio mútuo", async () => {
        const alice = await createUser("Alice3", "alice3-s@test.com");
        const bob = await createUser("Bob3", "bob3-s@test.com");
        const room = await Room.create({
            type: "direct",
            participants: [alice._id, bob._id],
        });
        await User.updateOne(
            { _id: alice._id },
            { $addToSet: { blockedUsers: bob._id } },
        );

        const clientAlice = await connectClient(alice._id.toString());
        await joinRoom(clientAlice, room._id.toString());

        const ackError = await new Promise<string | undefined>((resolve) => {
            clientAlice.emit(
                "message",
                {
                    roomId: room._id.toString(),
                    content: "não deveria enviar",
                    attachments: [],
                },
                (res: { error?: string }) => resolve(res?.error),
            );
        });
        expect(ackError).toBeTruthy();

        const persisted = await Message.countDocuments({
            room: room._id,
            content: "não deveria enviar",
        });
        expect(persisted).toBe(0);

        clientAlice.close();
    });

    it("reage com ack e transmite reaction_updated", async () => {
        const alice = await createUser("Alice4", "alice4-s@test.com");
        const bob = await createUser("Bob4", "bob4-s@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "reaja aqui",
        });

        const clientAlice = await connectClient(alice._id.toString());
        const clientBob = await connectClient(bob._id.toString());
        await joinRoom(clientAlice, room._id.toString());
        await joinRoom(clientBob, room._id.toString());

        const updatedPromise = waitFor(clientBob, "reaction_updated");
        const ackError = await new Promise<string | undefined>((resolve) => {
            clientAlice.emit(
                "toggle_reaction",
                {
                    roomId: room._id.toString(),
                    messageId: message._id.toString(),
                    emoji: "👍",
                },
                (res: { error?: string }) => resolve(res?.error),
            );
        });
        expect(ackError).toBeUndefined();

        const updated = (await updatedPromise) as {
            messageId: string;
            reactions: Record<string, string[]>;
        };
        expect(updated.messageId).toBe(message._id.toString());
        expect(updated.reactions["👍"]).toContain(alice._id.toString());

        const invalidAck = await new Promise<string | undefined>((resolve) => {
            clientAlice.emit(
                "toggle_reaction",
                {
                    roomId: room._id.toString(),
                    messageId: message._id.toString(),
                    emoji: "",
                },
                (res: { error?: string }) => resolve(res?.error),
            );
        });
        expect(invalidAck).toBeTruthy();

        clientAlice.close();
        clientBob.close();
    });

    it("exclui para todos, remove e atualiza preview da sala", async () => {
        const alice = await createUser("Alice5", "alice5-s@test.com");
        const bob = await createUser("Bob5", "bob5-s@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        await Message.create({
            sender: alice._id,
            room: room._id,
            content: "anterior",
        });
        const latest = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "a excluir",
        });

        const clientAlice = await connectClient(alice._id.toString());
        const clientBob = await connectClient(bob._id.toString());
        await joinRoom(clientAlice, room._id.toString());
        await joinRoom(clientBob, room._id.toString());

        const deletedPromise = waitFor(clientBob, "message_deleted");
        const roomUpdatedPromise = waitFor(clientBob, "room_updated");
        clientAlice.emit("delete_message", {
            roomId: room._id.toString(),
            messageId: latest._id.toString(),
        });

        const deletedId = await deletedPromise;
        expect(deletedId).toBe(latest._id.toString());

        const roomUpdated = (await roomUpdatedPromise) as {
            _id: string;
            lastMessagePreview: string | null;
        };
        expect(roomUpdated._id).toBe(room._id.toString());
        expect(roomUpdated.lastMessagePreview).toBe("anterior");
        expect(await Message.findById(latest._id).lean()).toBeNull();

        clientAlice.close();
        clientBob.close();
    });

    it("reações concorrentes de usuários diferentes preservam todas (atomic toggle)", async () => {
        const alice = await createUser("Alice6", "alice6-s@test.com");
        const bob = await createUser("Bob6", "bob6-s@test.com");
        const carol = await createUser("Carol6", "carol6-s@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id, carol._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "reaja junto",
        });

        const clientAlice = await connectClient(alice._id.toString());
        const clientBob = await connectClient(bob._id.toString());
        const clientCarol = await connectClient(carol._id.toString());
        await joinRoom(clientAlice, room._id.toString());
        await joinRoom(clientBob, room._id.toString());
        await joinRoom(clientCarol, room._id.toString());

        const roomId = room._id.toString();
        const messageId = message._id.toString();
        const errors = await Promise.all([
            emitReaction(clientAlice, roomId, messageId, "👍"),
            emitReaction(clientBob, roomId, messageId, "👍"),
            emitReaction(clientCarol, roomId, messageId, "👍"),
        ]);
        expect(errors).toEqual([undefined, undefined, undefined]);

        const persisted = await Message.findById(messageId).lean();
        const users = reactionUsers(
            persisted?.reactions as Record<string, unknown[]> | undefined,
            "👍",
        );
        expect(users).toHaveLength(3);
        expect(new Set(users)).toEqual(
            new Set([
                alice._id.toString(),
                bob._id.toString(),
                carol._id.toString(),
            ]),
        );

        clientAlice.close();
        clientBob.close();
        clientCarol.close();
    });

    it("toggles concorrentes do mesmo usuário seguem a semântica de alternância sem duplicar", async () => {
        const alice = await createUser("Alice7", "alice7-s@test.com");
        const bob = await createUser("Bob7", "bob7-s@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id],
        });
        const message = await Message.create({
            sender: bob._id,
            room: room._id,
            content: "alternar",
            reactions: { "👍": [alice._id] },
        });

        const clientAlice = await connectClient(alice._id.toString());
        await joinRoom(clientAlice, room._id.toString());

        const roomId = room._id.toString();
        const messageId = message._id.toString();
        // Dois toggles do mesmo usuário a partir de um estado já reativo:
        // remove -> adiciona = presente (sem duplicar).
        const errors = await Promise.all([
            emitReaction(clientAlice, roomId, messageId, "👍"),
            emitReaction(clientAlice, roomId, messageId, "👍"),
        ]);
        expect(errors).toEqual([undefined, undefined]);

        const persisted = await Message.findById(messageId).lean();
        const users = reactionUsers(
            persisted?.reactions as Record<string, unknown[]> | undefined,
            "👍",
        );
        expect(users).toEqual([alice._id.toString()]);

        clientAlice.close();
    });

    it("toggle concorrente preserva reação existente de outro usuário", async () => {
        const alice = await createUser("Alice8", "alice8-s@test.com");
        const bob = await createUser("Bob8", "bob8-s@test.com");
        const carol = await createUser("Carol8", "carol8-s@test.com");
        const room = await Room.create({
            type: "group",
            participants: [alice._id, bob._id, carol._id],
        });
        const message = await Message.create({
            sender: alice._id,
            room: room._id,
            content: "preservar",
            reactions: { "👍": [alice._id] },
        });

        const clientBob = await connectClient(bob._id.toString());
        const clientCarol = await connectClient(carol._id.toString());
        await joinRoom(clientBob, room._id.toString());
        await joinRoom(clientCarol, room._id.toString());

        const roomId = room._id.toString();
        const messageId = message._id.toString();
        const errors = await Promise.all([
            emitReaction(clientBob, roomId, messageId, "👍"),
            emitReaction(clientCarol, roomId, messageId, "👍"),
        ]);
        expect(errors).toEqual([undefined, undefined]);

        const persisted = await Message.findById(messageId).lean();
        const users = reactionUsers(
            persisted?.reactions as Record<string, unknown[]> | undefined,
            "👍",
        );
        expect(users).toHaveLength(3);
        expect(new Set(users)).toEqual(
            new Set([
                alice._id.toString(),
                bob._id.toString(),
                carol._id.toString(),
            ]),
        );

        clientBob.close();
        clientCarol.close();
    });
});
