import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import bcrypt from "bcryptjs";
import User from "../models/User";
import Friendship from "../models/Friendship";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import * as friendship from "../services/friendship";
import { sendLocalizedPush } from "../services/pushNotification";
import { getPushCopy } from "../i18n/push";
import { SUPPORTED_LANGUAGES } from "../../../shared/i18n";
import {
    blockUserService,
    deleteAccount,
    getPublicProfile,
} from "../services/user";
import { discoverUsers } from "../services/discover";

vi.mock("../services/pushNotification", () => ({
    sendLocalizedPush: vi.fn().mockResolvedValue(undefined),
}));

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: await bcrypt.hash("password123", 10),
        verified: true,
    });
}

function id(doc: { _id: unknown }): string {
    return (doc._id as { toString(): string }).toString();
}
function reqId(state: unknown): string {
    return (state as { requestId: string }).requestId;
}

beforeAll(startTestDb, 180_000);
afterAll(stopTestDb, 30_000);
beforeEach(async () => {
    await clearTestDb();
    vi.mocked(sendLocalizedPush).mockClear();
});

describe("friendship: solicitaÃ§Ãµes", () => {
    it("envia solicitaÃ§Ã£o criando status pending", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");

        const { friendship: doc, created } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );

        expect(created).toBe(true);
        expect(doc.status).toBe("pending");
        expect(doc).toMatchObject({ direction: "outgoing" });
        expect((doc as unknown as { requestId?: string }).requestId).toBeDefined();
    });

    it("nÃ£o permite enviar para si mesmo", async () => {
        const a = await createUser("Ana", "ana@test.com");
        await expect(
            friendship.sendFriendRequest(id(a), id(a)),
        ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("retorna 404 quando o alvo nÃ£o existe", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const missing = "0123456789abcdef01234567";
        await expect(
            friendship.sendFriendRequest(id(a), missing),
        ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("bloqueia envio duplicado na mesma direÃ§Ã£o", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        await friendship.sendFriendRequest(id(a), id(b));

        await expect(
            friendship.sendFriendRequest(id(a), id(b)),
        ).rejects.toMatchObject({
            statusCode: 409,
            details: { code: "FRIEND_REQUEST_EXISTS", reciprocal: false },
        });
    });

    it("reconhece solicitaÃ§Ã£o recÃ­proca como incoming (nÃ£o aceita automaticamente)", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        await friendship.sendFriendRequest(id(a), id(b));

        await expect(
            friendship.sendFriendRequest(id(b), id(a)),
        ).rejects.toMatchObject({
            statusCode: 409,
            details: {
                code: "FRIEND_REQUEST_EXISTS",
                reciprocal: true,
                friendship: { status: "pending", direction: "incoming" },
            },
        });

        const count = await Friendship.countDocuments();
        expect(count).toBe(1);
    });
});

describe("friendship: aceitar / rejeitar / cancelar / remover", () => {
    it("aceita solicitaÃ§Ã£o e define friendSince", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );

        const { friendship: accepted } = await friendship.acceptFriendRequest(
            id(b),
            reqId(req),
        );

        expect(accepted.status).toBe("accepted");
        expect(
            (accepted as unknown as { friendSince?: string }).friendSince,
        ).toBeDefined();
    });

    it("nÃ£o deixa quem nÃ£o Ã© destinatÃ¡rio aceitar", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );

        await expect(
            friendship.acceptFriendRequest(id(a), reqId(req)),
        ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejeita solicitaÃ§Ã£o removendo o documento", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );

        const result = await friendship.rejectFriendRequest(id(b), reqId(req));
        expect(result.removed).toBe(true);
        expect(await Friendship.countDocuments()).toBe(0);
    });

    it("cancela solicitaÃ§Ã£o pendente do remetente", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );

        const result = await friendship.cancelFriendRequest(id(a), reqId(req));
        expect(result.removed).toBe(true);
        expect(await Friendship.countDocuments()).toBe(0);
    });

    it("remove amizade existente", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );
        await friendship.acceptFriendRequest(id(b), reqId(req));

        const result = await friendship.removeFriend(id(a), id(b));
        expect(result.removed).toBe(true);
        expect(await Friendship.countDocuments()).toBe(0);
    });

    it("permite nova solicitaÃ§Ã£o apÃ³s rejeiÃ§Ã£o", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );
        await friendship.rejectFriendRequest(id(b), reqId(req));

        const second = await friendship.sendFriendRequest(id(a), id(b));
        expect(second.created).toBe(true);
    });
});

describe("friendship: bloqueio", () => {
    it("impede envio quando hÃ¡ bloqueio em qualquer direÃ§Ã£o", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        await blockUserService(id(a), id(b));

        await expect(
            friendship.sendFriendRequest(id(a), id(b)),
        ).rejects.toMatchObject({ statusCode: 403 });
        await expect(
            friendship.sendFriendRequest(id(b), id(a)),
        ).rejects.toMatchObject({ statusCode: 403 });
    });

    it("bloquear remove amizade existente e nÃ£o restaura ao desbloquear", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );
        await friendship.acceptFriendRequest(id(b), reqId(req));
        expect(await Friendship.countDocuments()).toBe(1);

        await blockUserService(id(a), id(b));
        expect(await Friendship.countDocuments()).toBe(0);

        const state = await friendship.getFriendshipState(id(a), id(b));
        expect(state.status).toBe("none");
    });
});

describe("friendship: listagem e paginaÃ§Ã£o", () => {
    it("lista amigos com paginaÃ§Ã£o por cursor", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const c = await createUser("Carla", "carla@test.com");
        await User.updateOne(
            { _id: b._id },
            { city: "São Paulo", lastSeen: new Date("2024-01-01T00:00:00.000Z") },
        );
        await User.updateOne({ _id: c._id }, { city: "Lisboa" });
        for (const other of [b, c]) {
            const { friendship: req } = await friendship.sendFriendRequest(
                id(a),
                id(other),
            );
            await friendship.acceptFriendRequest(id(other), reqId(req));
        }

        const first = await friendship.listFriends(id(a), { limit: 1 });
        expect(first.friends).toHaveLength(1);
        expect(first.nextCursor).not.toBeNull();

        const [before, beforeId] = first.nextCursor!.split("|");
        const second = await friendship.listFriends(id(a), {
            limit: 1,
            before,
            beforeId,
        });
        expect(second.friends).toHaveLength(1);
        expect(second.nextCursor).toBeNull();

        const users = [...first.friends, ...second.friends].map(
            (entry) => entry.user,
        );
        expect(users.find((user) => user.name === "Bruno")).toMatchObject({
            city: "São Paulo",
            lastSeen: "2024-01-01T00:00:00.000Z",
        });
        expect(users.find((user) => user.name === "Carla")).toMatchObject({
            city: "Lisboa",
            lastSeen: null,
        });
    });

    it("retorna estados em lote para o Discover", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const c = await createUser("Carla", "carla@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );
        await friendship.acceptFriendRequest(id(b), reqId(req));

        const states = await friendship.getFriendshipStates(id(a), [
            id(b),
            id(c),
        ]);
        expect(states[id(b)].status).toBe("accepted");
        expect(states[id(c)].status).toBe("none");
    });
});

describe("friendship: integraÃ§Ã£o com perfil, descobrimento e exclusÃ£o de conta", () => {
    it("inclui friendship no perfil pÃºblico", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );

        const profile = await getPublicProfile(id(a), id(b));
        expect(profile.friendship).toMatchObject({
            status: "pending",
            direction: "incoming",
            requestId: reqId(req),
        });
    });

    it("inclui friendship no resultado do Discover", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );
        await friendship.acceptFriendRequest(id(b), reqId(req));

        const page = await discoverUsers(id(a), {
            sort: "recent",
            page: 1,
            limit: 24,
        });
        const target = page.users.find((u) => u._id === id(b));
        expect(target?.friendship?.status).toBe("accepted");
    });

    it("remove vÃ­nculos de amizade ao excluir a conta", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");
        const { friendship: req } = await friendship.sendFriendRequest(
            id(a),
            id(b),
        );
        await friendship.acceptFriendRequest(id(b), reqId(req));
        expect(await Friendship.countDocuments()).toBe(1);

        await deleteAccount(id(a), "password123");

        expect(await User.findById(id(a))).toBeNull();
        expect(await Friendship.countDocuments()).toBe(0);
    });
});
describe("friendship: notificações push localizadas", () => {
    it("dispara push localizado ao enviar e aceitar solicitação", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");

        const { friendship: req } = await friendship.sendFriendRequest(id(a), id(b));
        expect(sendLocalizedPush).toHaveBeenCalledTimes(1);

        await friendship.acceptFriendRequest(id(b), reqId(req));
        expect(sendLocalizedPush).toHaveBeenCalledTimes(2);
    });

    it("fornece textos de amizade em todos os idiomas", () => {
        for (const language of SUPPORTED_LANGUAGES) {
            const copy = getPushCopy(language);
            expect(copy.friendRequest("Ana")).toContain("Ana");
            expect(copy.friendAccepted("Ana")).toContain("Ana");
        }
    });
});
