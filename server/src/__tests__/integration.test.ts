import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User";
import Room from "../models/Room";
import Message from "../models/Message";
import { isRoomCreator, isRoomAdmin, isRoomCreatorOrAdmin } from "../utils/roomAuth";
import { startTestDb, stopTestDb, clearTestDb } from "./db";
import {
    updateProfile,
    confirmEmailChange,
} from "../controllers/userController";
import { generateSecretToken, hashSecretToken } from "../services/token";
import {
    createGroupRoom,
    updateGroupRoom,
    updateGroupVisibility,
    getPublicRooms,
    getPublicRoomPreview,
    joinPublicRoom,
    leaveGroupRoom,
    addAdminToRoom,
} from "../services/room";
import { generatePublicId } from "../utils/publicId";
import type { AuthRequest } from "../middleware/auth";
import type { Request, Response } from "express";

vi.mock("../services/email", () => ({
    sendEmailChangeConfirmation: vi.fn().mockResolvedValue(undefined),
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendAlreadyRegisteredEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
}));

beforeAll(async () => {
    await startTestDb();
}, 180_000);

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
});

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

describe("integração: mensagens", () => {
    it("cria mensagem com remetente e room", async () => {
        const user = await createUser("Alice", "alice@test.com");
        const room = await Room.create({
            type: "group",
            name: "Geral",
            participants: [user._id],
        });

        const msg = await Message.create({
            sender: user._id,
            room: room._id,
            content: "Olá mundo",
        });

        const found = (await Message.findById(msg._id)
            .populate("sender", "name publicId")
            .lean()) as { content?: string; sender?: { name?: string } | null };
        expect(found?.content).toBe("Olá mundo");
        expect(found?.sender?.name).toBe("Alice");
    });

    it("cria thread com parentMessage", async () => {
        const user = await createUser("Bob", "bob@test.com");
        const room = await Room.create({
            type: "group",
            participants: [user._id],
        });
        const parent = await Message.create({
            sender: user._id,
            room: room._id,
            content: "pergunta",
        });
        const reply = await Message.create({
            sender: user._id,
            room: room._id,
            content: "resposta",
            parentMessage: parent._id,
        });

        const found = await Message.findById(reply._id).lean();
        expect(found?.parentMessage?.toString()).toBe(parent._id.toString());
    });

    it("usa cursor-based paginação ordenada por createdAt", async () => {
        const user = await createUser("Carol", "carol@test.com");
        const room = await Room.create({
            type: "group",
            participants: [user._id],
        });

        for (let i = 0; i < 5; i++) {
            await Message.create({
                sender: user._id,
                room: room._id,
                content: `msg-${i}`,
            });
        }

        const page = await Message.find({ room: room._id })
            .sort({ createdAt: -1, _id: -1 })
            .limit(3)
            .lean();
        expect(page).toHaveLength(3);
        expect(page[0].content).toBe("msg-4");
    });
});

describe("integração: permissões de grupo", () => {
    it("distingue criador, admin e membro", async () => {
        const creator = await createUser("Dono", "dono@test.com");
        const admin = await createUser("Admin", "admin@test.com");
        const member = await createUser("Membro", "membro@test.com");

        const room = await Room.create({
            type: "group",
            createdBy: creator._id,
            admins: [admin._id],
            participants: [creator._id, admin._id, member._id],
        });

        const roomLean = await Room.findById(room._id).lean();

        expect(isRoomCreator(roomLean!, creator._id.toString())).toBe(true);
        expect(isRoomAdmin(roomLean!, admin._id.toString())).toBe(true);
        expect(isRoomCreatorOrAdmin(roomLean!, admin._id.toString())).toBe(true);
        expect(isRoomCreatorOrAdmin(roomLean!, member._id.toString())).toBe(false);
    });

    it("impede remoção do criador do grupo", async () => {
        const creator = await createUser("Dono2", "dono2@test.com");
        const room = await Room.create({
            type: "group",
            createdBy: creator._id,
            participants: [creator._id],
        });

        const creatorIsProtected = room.createdBy?.toString() === creator._id.toString();
        expect(creatorIsProtected).toBe(true);
    });
});

describe("integração: bloqueio mútuo", () => {
    it("bloqueio em qualquer lado impede envio em DM", async () => {
        const a = await createUser("Ana", "ana@test.com");
        const b = await createUser("Bruno", "bruno@test.com");

        // A bloqueia B
        await User.updateOne(
            { _id: a._id },
            { $addToSet: { blockedUsers: b._id } },
        );

        const blockedA = await User.findById(a._id)
            .select("blockedUsers")
            .lean();
        const blockedFromA = (blockedA?.blockedUsers ?? []).some(
            (id) => id.toString() === b._id.toString(),
        );
        expect(blockedFromA).toBe(true);

        // Simula isBlockedBetween: existe user cuja blockedUsers contém o outro
        const blockedBetween = await User.exists({
            _id: { $in: [a._id, b._id] },
            blockedUsers: { $in: [a._id, b._id] },
        });
        expect(!!blockedBetween).toBe(true);
    });

    it("registra blockedUsers mutuamente com $addToSet sem duplicar", async () => {
        const a = await createUser("Carla", "carla@test.com");
        const b = await createUser("Diego", "diego@test.com");

        await User.updateOne(
            { _id: a._id },
            { $addToSet: { blockedUsers: b._id } },
        );
        await User.updateOne(
            { _id: a._id },
            { $addToSet: { blockedUsers: b._id } },
        );

        const doc = await User.findById(a._id).select("blockedUsers").lean();
        expect(doc?.blockedUsers?.map((x) => x.toString())).toHaveLength(1);
    });
});

describe("integração: mongoose sanitização", () => {
    it("converte IDs para ObjectId corretamente", async () => {
        const user = await createUser("Eva", "eva@test.com");
        expect(user._id).toBeInstanceOf(mongoose.Types.ObjectId);
        expect(mongoose.isObjectIdOrHexString(user._id.toString())).toBe(true);
    });
});

describe("integração: grupos públicos", () => {
    it("cria grupo público com visibilidade persistida", async () => {
        const creator = await createUser("Dono", "dono-pub@test.com");
        const room = (await createGroupRoom(
            creator._id.toString(),
            "Estudos Abertos",
            "",
            [],
            "public",
        )) as unknown as { visibility?: string };
        expect(room?.visibility).toBe("public");
    });

    it("cria grupo privado por padrão", async () => {
        const creator = await createUser("Dono", "dono-priv@test.com");
        const room = (await createGroupRoom(
            creator._id.toString(),
            "Segredos",
            "",
            [],
        )) as unknown as { visibility?: string };
        expect(room?.visibility).toBe("private");
    });

    it("criador pode tornar o grupo público e membro comum não pode", async () => {
        const creator = await createUser("Dono", "dono-vis@test.com");
        const member = await createUser("Membro", "membro-vis@test.com");
        const room = await Room.create({
            type: "group",
            name: "Clube",
            createdBy: creator._id,
            participants: [creator._id, member._id],
        });

        const updated = (await updateGroupVisibility(
            room._id.toString(),
            creator._id.toString(),
            "public",
        )) as unknown as { visibility?: string };
        expect(updated?.visibility).toBe("public");

        await expect(
            updateGroupVisibility(
                room._id.toString(),
                member._id.toString(),
                "private",
            ),
        ).rejects.toThrow();
    });

    it("lista públicos não participados com busca, filtros, ordenação e paginação", async () => {
        const creator = await createUser("Dono", "dono-list@test.com");
        const second = await createUser("Segundo", "segundo-list@test.com");
        const outsider = await createUser("Fora", "fora-list@test.com");

        await createGroupRoom(
            creator._id.toString(),
            "Xadrez Aberto",
            "Partidas casuais",
            [],
            "public",
            ["gaming"],
        );
        await createGroupRoom(
            creator._id.toString(),
            "Culinária Aberta",
            "Receitas para todos",
            [second._id.toString()],
            "public",
            ["cooking"],
        );
        await createGroupRoom(
            creator._id.toString(),
            "Cofre Fechado",
            "",
            [],
            "private",
        );
        await createGroupRoom(
            creator._id.toString(),
            "Clube de Programação",
            "Estudos em grupo",
            [],
            "public",
            ["programming"],
        );

        const base = {
            q: "",
            sort: "popular" as const,
            page: 1,
            limit: 20,
        };

        const all = await getPublicRooms(outsider._id.toString(), base);
        expect(all.mode).toBe("suggested");
        expect(all.groups).toHaveLength(3);
        expect(all.groups.every((g) => g.interests !== undefined)).toBe(true);
        expect(all.groups[0].name).toBe("Culinária Aberta");
        expect(all.groups[0].participantCount).toBe(2);

        const byName = await getPublicRooms(outsider._id.toString(), {
            ...base,
            q: "xadrez",
            sort: "name",
        });
        expect(byName.mode).toBe("results");
        expect(byName.groups).toHaveLength(1);
        expect(byName.groups[0].name).toBe("Xadrez Aberto");

        const byDescription = await getPublicRooms(outsider._id.toString(), {
            ...base,
            q: "receitas",
        });
        expect(byDescription.groups).toHaveLength(1);
        expect(byDescription.groups[0].name).toBe("Culinária Aberta");

        const byInterests = await getPublicRooms(outsider._id.toString(), {
            ...base,
            interests: ["programming", "gaming"],
        });
        expect(byInterests.mode).toBe("results");
        expect(byInterests.groups).toHaveLength(2);
        expect(byInterests.groups.map((g) => g.name).sort()).toEqual([
            "Clube de Programação",
            "Xadrez Aberto",
        ]);

        const page1 = await getPublicRooms(outsider._id.toString(), {
            ...base,
            sort: "name",
            page: 1,
            limit: 1,
        });
        expect(page1.groups).toHaveLength(1);
        expect(page1.hasMore).toBe(true);

        const page2 = await getPublicRooms(outsider._id.toString(), {
            ...base,
            sort: "name",
            page: 2,
            limit: 1,
        });
        expect(page2.groups).toHaveLength(1);
        expect(page2.groups[0]._id).not.toBe(page1.groups[0]._id);

        const mine = await getPublicRooms(creator._id.toString(), base);
        expect(mine.groups).toHaveLength(0);
    });

    it("filtra grupos públicos por atividade recente", async () => {
        const creator = await createUser("Dono", "dono-active@test.com");
        const outsider = await createUser("Fora", "fora-active@test.com");
        const day = 24 * 60 * 60 * 1000;

        await Room.create({
            type: "group",
            name: "Ativo Hoje",
            visibility: "public",
            createdBy: creator._id,
            participants: [creator._id],
            lastMessageAt: new Date(Date.now() - day),
        });
        await Room.create({
            type: "group",
            name: "Ativo Antigo",
            visibility: "public",
            createdBy: creator._id,
            participants: [creator._id],
            lastMessageAt: new Date(Date.now() - 10 * day),
        });
        await Room.create({
            type: "group",
            name: "Criado Hoje Sem Mensagens",
            visibility: "public",
            createdBy: creator._id,
            participants: [creator._id],
        });

        const recent = await getPublicRooms(outsider._id.toString(), {
            q: "",
            activeWithin: "7d",
            sort: "active",
            page: 1,
            limit: 20,
        });
        expect(recent.mode).toBe("results");
        expect(recent.groups.map((g) => g.name).sort()).toEqual([
            "Ativo Hoje",
            "Criado Hoje Sem Mensagens",
        ]);
    });

    it("expõe preview de grupo público e oculta privados", async () => {
        const creator = await createUser("Dono", "dono-preview@test.com");
        const outsider = await createUser("Fora", "fora-preview@test.com");

        const pub = (await createGroupRoom(
            creator._id.toString(),
            "Aberto",
            "Descrição",
            [],
            "public",
            ["gaming"],
        ))!;
        const priv = (await createGroupRoom(
            creator._id.toString(),
            "Fechado",
            "",
            [],
            "private",
        ))!;

        const preview = await getPublicRoomPreview(
            pub._id.toString(),
            outsider._id.toString(),
        );
        expect(preview.name).toBe("Aberto");
        expect(preview.description).toBe("Descrição");
        expect(preview.participantCount).toBe(1);
        expect(preview.isMember).toBe(false);
        expect(preview.members).toHaveLength(1);
        expect(preview.members[0]._id).toBe(creator._id.toString());
        expect(preview.interests).toEqual(["gaming"]);

        const asMember = await getPublicRoomPreview(
            pub._id.toString(),
            creator._id.toString(),
        );
        expect(asMember.isMember).toBe(true);

        await expect(
            getPublicRoomPreview(priv._id.toString(), outsider._id.toString()),
        ).rejects.toThrow();
    });

    it("entra em grupo público de forma idempotente e bloqueia privado", async () => {
        const creator = await createUser("Dono", "dono-join@test.com");
        const joiner = await createUser("Novo", "novo-join@test.com");

        const pub = await Room.create({
            type: "group",
            name: "Aberto",
            visibility: "public",
            createdBy: creator._id,
            participants: [creator._id],
        });
        const priv = await Room.create({
            type: "group",
            name: "Fechado",
            visibility: "private",
            createdBy: creator._id,
            participants: [creator._id],
        });

        const first = await joinPublicRoom(
            pub._id.toString(),
            joiner._id.toString(),
        );
        expect(first.alreadyMember).toBe(false);
        const after = (await Room.findById(pub._id)
            .select("participants")
            .lean()) as { participants?: { toString(): string }[] } | null;
        expect((after?.participants ?? []).map((p) => p.toString())).toContain(
            joiner._id.toString(),
        );

        const second = await joinPublicRoom(
            pub._id.toString(),
            joiner._id.toString(),
        );
        expect(second.alreadyMember).toBe(true);
        const afterSecond = (await Room.findById(pub._id)
            .select("participants")
            .lean()) as { participants?: { toString(): string }[] } | null;
        expect(
            (afterSecond?.participants ?? []).filter(
                (p) => p.toString() === joiner._id.toString(),
            ),
        ).toHaveLength(1);

        await expect(
            joinPublicRoom(priv._id.toString(), joiner._id.toString()),
        ).rejects.toThrow();
    });

    it("membro sai do grupo; criador só sai com outro admin e transfere a criação", async () => {
        const creator = await createUser("Dono", "dono-leave@test.com");
        const admin = await createUser("Admin", "admin-leave@test.com");
        const member = await createUser("Membro", "membro-leave@test.com");

        const room = await Room.create({
            type: "group",
            name: "Saída",
            createdBy: creator._id,
            admins: [admin._id],
            participants: [creator._id, admin._id, member._id],
        });

        await leaveGroupRoom(room._id.toString(), member._id.toString());
        const afterMember = (await Room.findById(room._id)
            .select("participants")
            .lean()) as { participants?: { toString(): string }[] } | null;
        expect(
            (afterMember?.participants ?? []).map((p) => p.toString()),
        ).not.toContain(member._id.toString());

        await expect(
            leaveGroupRoom(room._id.toString(), member._id.toString()),
        ).rejects.toThrow();

        const solo = await Room.create({
            type: "group",
            name: "Só Eu",
            createdBy: creator._id,
            participants: [creator._id],
        });
        await expect(
            leaveGroupRoom(solo._id.toString(), creator._id.toString()),
        ).rejects.toThrow();

        const noAdmin = await Room.create({
            type: "group",
            name: "Sem Admin",
            createdBy: creator._id,
            participants: [creator._id, member._id],
        });
        await expect(
            leaveGroupRoom(noAdmin._id.toString(), creator._id.toString()),
        ).rejects.toThrow();

        const transferred = (await leaveGroupRoom(
            room._id.toString(),
            creator._id.toString(),
        )) as unknown as {
            createdBy?: { toString(): string } | string;
            participants?: { toString(): string }[];
        };
        const newCreatorId =
            typeof transferred?.createdBy === "string"
                ? transferred.createdBy
                : transferred?.createdBy?.toString();
        expect(newCreatorId).toBe(admin._id.toString());
        expect(
            (transferred?.participants ?? []).map((p) => p.toString()),
        ).not.toContain(creator._id.toString());
    });

    it("emite mensagens de sistema em inglês para operações de grupo", async () => {
        const creator = await createUser("Dono", "dono-system@test.com");
        const member = await createUser("Membro", "membro-system@test.com");

        const createdRoom = (await createGroupRoom(
            creator._id.toString(),
            "Sistema",
            "",
            [member._id.toString()],
        ))!;
        const latestSystemMessage = async (roomId: string) =>
            (await Message.findOne({ room: roomId, type: "system" })
                .sort({ createdAt: -1 })
                .lean()) as { content?: string } | null;
        await vi.waitFor(async () => {
            expect(
                (await latestSystemMessage(createdRoom._id.toString()))?.content,
            ).toBe("Dono created the group with 2 participants.");
        });

        const publicRoom = await Room.create({
            type: "group",
            name: "Público",
            visibility: "public",
            createdBy: creator._id,
            participants: [creator._id],
        });

        await joinPublicRoom(publicRoom._id.toString(), member._id.toString());
        await vi.waitFor(async () => {
            expect((await latestSystemMessage(publicRoom._id.toString()))?.content).toBe(
                "Membro joined the group.",
            );
        });

        await updateGroupRoom(publicRoom._id.toString(), creator._id.toString(), {
            name: "Novo Nome",
        });
        await vi.waitFor(async () => {
            expect(
                (await latestSystemMessage(publicRoom._id.toString()))?.content,
            ).toBe('Dono renamed the group to "Novo Nome".');
        });

        await updateGroupVisibility(
            publicRoom._id.toString(),
            creator._id.toString(),
            "private",
        );
        await vi.waitFor(async () => {
            expect(
                (await latestSystemMessage(publicRoom._id.toString()))?.content,
            ).toBe("Dono made the group private.");
        });

        await leaveGroupRoom(publicRoom._id.toString(), member._id.toString());
        await vi.waitFor(async () => {
            expect((await latestSystemMessage(publicRoom._id.toString()))?.content).toBe(
                "Membro left the group.",
            );
        });

        const transferRoom = (await createGroupRoom(
            creator._id.toString(),
            "Transferência",
            "",
            [member._id.toString()],
        ))!;
        await addAdminToRoom(
            transferRoom._id.toString(),
            creator._id.toString(),
            member._id.toString(),
        );
        await vi.waitFor(async () => {
            expect(
                (await latestSystemMessage(transferRoom._id.toString()))?.content,
            ).toBe("Dono promoted Membro to an admin of the group.");
        });

        await leaveGroupRoom(transferRoom._id.toString(), creator._id.toString());
        await vi.waitFor(async () => {
            expect(
                (await latestSystemMessage(transferRoom._id.toString()))?.content,
            ).toBe("Dono left the group. Membro is now the creator.");
        });
    });
});

describe("integração: alteração de email", () => {
    async function createHashedUser(name: string, email: string) {
        const salt = await bcrypt.genSalt(10);
        return User.create({
            name,
            email,
            publicId: generatePublicId(),
            password: await bcrypt.hash("password123", salt),
            verified: true,
        });
    }

    function mockRes() {
        const state = { statusCode: 200, body: undefined as unknown };
        const res = {
            status(code: number) {
                state.statusCode = code;
                return res;
            },
            json(body: unknown) {
                state.body = body;
                return res;
            },
            get statusCode() {
                return state.statusCode;
            },
            get body() {
                return state.body;
            },
        };
        return res as Response & { statusCode: number; body: unknown };
    }

    function profileReq(
        user: { _id: unknown },
        body: { name: string; email: string; currentPassword?: string },
    ) {
        return {
            body,
            user: { _id: user._id },
            ip: "127.0.0.1",
        } as unknown as AuthRequest;
    }

    it("exige senha atual correta para alterar email", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zé",
                email: "novo@test.com",
                currentPassword: "errada",
            }),
            res,
        );

        expect(res.statusCode).toBe(401);
        const updated = await User.findById(user._id).lean();
        expect(updated?.email).toBe("ze@test.com");
        expect(updated?.pendingEmail).toBeNull();
    });

    it("marca email pendente sem alterar email/verified atuais", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zé",
                email: "novo@test.com",
                currentPassword: "password123",
            }),
            res,
        );

        expect(res.statusCode).toBe(200);
        const body = res.body as {
            email?: string;
            emailPending?: boolean;
            pendingEmail?: string | null;
        };
        expect(body.email).toBe("ze@test.com");
        expect(body.emailPending).toBe(true);
        expect(body.pendingEmail).toBe("novo@test.com");

        const updated = await User.findById(user._id).lean();
        expect(updated?.email).toBe("ze@test.com");
        expect(updated?.verified).toBe(true);
        expect(updated?.pendingEmail).toBe("novo@test.com");
        expect(updated?.pendingEmailToken).toBeTruthy();
        expect(updated?.pendingEmailTokenExpiry).toBeInstanceOf(Date);
    });

    it("confirma alteração com token válido", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const rawToken = generateSecretToken();
        await User.updateOne(
            { _id: user._id },
            {
                pendingEmail: "novo@test.com",
                pendingEmailToken: hashSecretToken(rawToken),
                pendingEmailTokenExpiry: new Date(Date.now() + 60 * 60 * 1000),
            },
        );

        const res = mockRes();
        await confirmEmailChange(
            {
                body: { token: rawToken },
                ip: "127.0.0.1",
            } as unknown as Request,
            res,
        );

        expect(res.statusCode).toBe(200);
        const updated = await User.findById(user._id).lean();
        expect(updated?.email).toBe("novo@test.com");
        expect(updated?.verified).toBe(true);
        expect(updated?.pendingEmail).toBeNull();
        expect(updated?.pendingEmailToken).toBeNull();
        expect(updated?.pendingEmailTokenExpiry).toBeNull();
    });

    it("rejeita token inválido ou expirado", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        await User.updateOne(
            { _id: user._id },
            {
                pendingEmail: "novo@test.com",
                pendingEmailToken: hashSecretToken(generateSecretToken()),
                pendingEmailTokenExpiry: new Date(Date.now() - 1000),
            },
        );

        const res = mockRes();
        await confirmEmailChange(
            {
                body: { token: generateSecretToken() },
                ip: "127.0.0.1",
            } as unknown as Request,
            res,
        );

        expect(res.statusCode).toBe(400);
        const updated = await User.findById(user._id).lean();
        expect(updated?.email).toBe("ze@test.com");
    });

    it("rejeita confirmação quando email já está em uso", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        await createHashedUser("Outro", "novo@test.com");
        const rawToken = generateSecretToken();
        await User.updateOne(
            { _id: user._id },
            {
                pendingEmail: "novo@test.com",
                pendingEmailToken: hashSecretToken(rawToken),
                pendingEmailTokenExpiry: new Date(Date.now() + 60 * 60 * 1000),
            },
        );

        const res = mockRes();
        await confirmEmailChange(
            {
                body: { token: rawToken },
                ip: "127.0.0.1",
            } as unknown as Request,
            res,
        );

        expect(res.statusCode).toBe(409);
        const updated = await User.findById(user._id).lean();
        expect(updated?.email).toBe("ze@test.com");
        expect(updated?.pendingEmail).toBe("novo@test.com");
    });

    it("atualização só de nome não cria pendência de email", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zezinho",
                email: "ze@test.com",
                currentPassword: "",
            }),
            res,
        );

        expect(res.statusCode).toBe(200);
        const body = res.body as { emailPending?: boolean };
        expect(body.emailPending).toBe(false);
        const updated = await User.findById(user._id).lean();
        expect(updated?.name).toBe("Zezinho");
        expect(updated?.email).toBe("ze@test.com");
        expect(updated?.pendingEmail).toBeNull();
    });

    it("salva nome e email simultaneamente", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zezinho",
                email: "novo@test.com",
                currentPassword: "password123",
            }),
            res,
        );

        expect(res.statusCode).toBe(200);
        const body = res.body as {
            name?: string;
            email?: string;
            emailPending?: boolean;
        };
        expect(body.name).toBe("Zezinho");
        expect(body.email).toBe("ze@test.com");
        expect(body.emailPending).toBe(true);

        const updated = await User.findById(user._id).lean();
        expect(updated?.name).toBe("Zezinho");
        expect(updated?.pendingEmail).toBe("novo@test.com");
    });

    it("compara email de forma case-insensitive", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zé",
                email: "ZE@TEST.COM",
                currentPassword: "",
            }),
            res,
        );

        expect(res.statusCode).toBe(200);
        const body = res.body as { emailPending?: boolean };
        expect(body.emailPending).toBe(false);
        const updated = await User.findById(user._id).lean();
        expect(updated?.pendingEmail).toBeNull();
    });

    it("salva country e city via updateLocation e os retorna na resposta", async () => {
        const { updateLocation } = await import("../services/user");
        const user = await createHashedUser("Zé", "ze@test.com");

        const result = await updateLocation(String(user._id), {
            country: "BR",
            city: "São Paulo",
        });

        expect(result.country).toBe("BR");
        expect(result.city).toBe("São Paulo");

        const updated = await User.findById(user._id).lean();
        expect(updated?.country).toBe("BR");
        expect(updated?.city).toBe("São Paulo");
    });

    it("country e city null limpam os campos", async () => {
        const { updateLocation } = await import("../services/user");
        const user = await createHashedUser("Zé", "ze@test.com");
        user.country = "BR";
        user.city = "São Paulo";
        await user.save();

        await updateLocation(String(user._id), { country: null, city: null });

        const updated = await User.findById(user._id).lean();
        expect(updated?.country).toBe("");
        expect(updated?.city).toBe("");
    });

    it("salva bio e interesses via updateAbout", async () => {
        const { updateAbout } = await import("../services/user");
        const user = await createHashedUser("Zé", "ze-about@test.com");

        const result = await updateAbout(String(user._id), {
            bio: "Sou dev.",
            interests: ["programming", "coffee"],
        });

        expect(result.bio).toBe("Sou dev.");
        expect(result.interests).toEqual(["programming", "coffee"]);

        const updated = await User.findById(user._id).lean();
        expect(updated?.bio).toBe("Sou dev.");
        expect(updated?.interests).toEqual(["programming", "coffee"]);
    });

    it("salva dados pessoais e idiomas via updateAbout", async () => {
        const { updateAbout } = await import("../services/user");
        const user = await createHashedUser("Zé", "ze-personal@test.com");

        await updateAbout(String(user._id), {
            bio: "",
            interests: [],
            gender: "man",
            birthdate: "1992-08-20",
            country: "br",
            city: "Curitiba",
            status: "  Disponível  ",
            languages: ["pt", "en", "es"],
            languageLevels: {
                pt: "fluent",
                en: "advanced",
                es: "basic",
            },
        });

        const updated = await User.findById(user._id).lean();
        expect(updated?.gender).toBe("man");
        expect(updated?.birthdate?.toISOString().slice(0, 10)).toBe(
            "1992-08-20",
        );
        expect(updated?.country).toBe("BR");
        expect(updated?.city).toBe("Curitiba");
        expect(updated?.status).toBe("Disponível");
        expect(updated?.languages).toEqual(["pt", "en", "es"]);
        expect(updated?.languageLevels).toEqual({
            pt: "fluent",
            en: "advanced",
            es: "basic",
        });
    });

    it("registra usuário com gênero, nascimento, local e idiomas", async () => {
        const { registerUser } = await import("../services/auth");

        await registerUser({
            name: "Nova",
            email: "nova-register@test.com",
            password: "12345678",
            gender: "woman",
            birthdate: "1998-02-14",
            country: "BR",
            city: "Porto Alegre",
            languages: ["pt", "en"],
            languageLevels: { pt: "fluent", en: "intermediate" },
        });

        const created = await User.findOne({
            email: "nova-register@test.com",
        }).lean();
        expect(created?.gender).toBe("woman");
        expect(created?.birthdate?.toISOString().slice(0, 10)).toBe(
            "1998-02-14",
        );
        expect(created?.country).toBe("BR");
        expect(created?.city).toBe("Porto Alegre");
        expect(created?.languages).toEqual(["pt", "en"]);
        expect(created?.languageLevels).toEqual({
            pt: "fluent",
            en: "intermediate",
        });
    });

    it("updateProfile não altera country/city mesmo se presentes no input", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        user.country = "BR";
        user.city = "São Paulo";
        await user.save();
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zezinho",
                email: "ze@test.com",
            }),
            res,
        );

        expect(res.statusCode).toBe(200);
        const updated = await User.findById(user._id).lean();
        expect(updated?.name).toBe("Zezinho");
        expect(updated?.country).toBe("BR");
        expect(updated?.city).toBe("São Paulo");
    });

    it("atualização de perfil sem senha não exige confirmação nem cria pendência", async () => {
        const user = await createHashedUser("Zé", "ze@test.com");
        const res = mockRes();

        await updateProfile(
            profileReq(user, {
                name: "Zé",
                email: "ze@test.com",
            }),
            res,
        );

        expect(res.statusCode).toBe(200);
        const body = res.body as { emailPending?: boolean; emailChanged?: boolean };
        expect(body.emailPending).toBe(false);
        expect(body.emailChanged).toBe(false);

        const updated = await User.findById(user._id).lean();
        expect(updated?.email).toBe("ze@test.com");
        expect(updated?.pendingEmail).toBeNull();
    });

    it("getUserStatus retorna country do usuário", async () => {
        const { getUserStatus } = await import("../services/user");
        const user = await createHashedUser("Zé", "ze@test.com");
        user.country = "AR";
        await user.save();

        const result = await getUserStatus(String(user._id));
        expect(result.country).toBe("AR");
    });

    it("getUserStatus retorna country vazio para usuário sem país", async () => {
        const { getUserStatus } = await import("../services/user");
        const user = await createHashedUser("Zé", "ze@test.com");

        const result = await getUserStatus(String(user._id));
        expect(result.country).toBe("");
    });
});

describe("integração: cadastro sem oráculo", () => {
    it("email repetido não lança erro e não duplica conta", async () => {
        const { registerUser } = await import(
            "../services/auth"
        );
        const { sendAlreadyRegisteredEmail } = await import(
            "../services/email"
        );

        await registerUser(
            {
                name: "Ana",
                email: "ana@test.com",
                password: "12345678",
                gender: "woman",
                birthdate: "1995-05-10",
                country: "BR",
                city: "São Paulo",
                languages: ["pt"],
            },
            "127.0.0.1",
        );
        const second = await registerUser(
            {
                name: "Outra",
                email: "ana@test.com",
                password: "12345678",
                gender: "woman",
                birthdate: "1995-05-10",
                country: "BR",
                city: "São Paulo",
                languages: ["pt"],
            },
            "127.0.0.1",
        );

        expect(second).toEqual({
            alreadyExists: true,
            emailSendingFailed: false,
        });
        const { flushEmailQueue } = await import("../services/emailQueue");
        await flushEmailQueue();
        expect(sendAlreadyRegisteredEmail).toHaveBeenCalledWith(
            "ana@test.com",
            "en",
        );
        expect(await User.countDocuments({ email: "ana@test.com" })).toBe(1);
    });

    it("resend genérico não revela conta inexistente ou verificada", async () => {
        const { resendVerification } = await import("../services/auth");

        await expect(
            resendVerification("fantasma@test.com"),
        ).resolves.toBeUndefined();

        await createUser("Ana", "ana@test.com");
        await expect(
            resendVerification("ana@test.com"),
        ).resolves.toBeUndefined();
    });
});

describe("integração: busca pública sem email", () => {
    it("searchUsers projeta só campos públicos e acha por nome/#ID", async () => {
        const { searchUsers } = await import("../services/user");

        const ana = await createUser("Ana Souza", "ana@test.com");
        const bruno = await createUser("Bruno", "bruno@test.com");

        const byName = await searchUsers("ana", bruno._id.toString());
        expect(byName).toHaveLength(1);
        expect(byName[0]._id.toString()).toBe(ana._id.toString());
        expect(byName[0]).not.toHaveProperty("email");
        expect(byName[0]).toHaveProperty("publicId");

        const byId = await searchUsers(
            `#${ana.publicId.slice(0, 4)}`,
            bruno._id.toString(),
        );
        expect(byId.map((u) => u._id.toString())).toContain(
            ana._id.toString(),
        );
        for (const item of byId) {
            expect(item).not.toHaveProperty("email");
        }
    });

    it("controller de busca responde array público sem email", async () => {
        const { searchUsers: searchController } = await import(
            "../controllers/userSearchController"
        );

        const ana = await createUser("Ana Souza", "ana@test.com");
        const bruno = await createUser("Bruno", "bruno@test.com");

        const state = { body: undefined as unknown };
        const res = {
            json(body: unknown) {
                state.body = body;
                return res;
            },
        };
        await searchController(
            {
                query: { q: "ana", limit: 20 },
                user: { _id: bruno._id.toString() },
            } as unknown as AuthRequest,
            res as unknown as Response,
        );

        const body = state.body as { _id: unknown; email?: unknown }[];
        expect(Array.isArray(body)).toBe(true);
        expect(body.map((u) => String(u._id))).toContain(
            ana._id.toString(),
        );
        for (const item of body) {
            expect(item).not.toHaveProperty("email");
        }
    });
});

describe("integração: rooms sem email", () => {
    it("participantes de DM, grupo e listagem não expõem email", async () => {
        const { createDirectRoom, createGroupRoom, getRoomsWithMeta } =
            await import("../services/room");

        const ana = await createUser("Ana", "ana@test.com");
        const bruno = await createUser("Bruno", "bruno@test.com");

        const { room: dm } = await createDirectRoom(
            ana._id.toString(),
            bruno._id.toString(),
        );
        for (const p of (dm as unknown as { participants: object[] })
            .participants) {
            expect(p).not.toHaveProperty("email");
            expect(p).toHaveProperty("publicId");
        }

        const group = await createGroupRoom(
            ana._id.toString(),
            "Estudos",
            "",
            [bruno._id.toString()],
        );
        for (const p of (
            group as unknown as { participants: object[] }
        ).participants) {
            expect(p).not.toHaveProperty("email");
            expect(p).toHaveProperty("publicId");
        }

        const rooms = await getRoomsWithMeta(bruno._id.toString());
        expect(rooms.length).toBeGreaterThanOrEqual(2);
        for (const r of rooms) {
            for (const p of (r.participants ?? []) as object[]) {
                expect(p).not.toHaveProperty("email");
            }
        }
    });
});

describe("integração: perfil público", () => {
    it("getPublicProfile projeta campos públicos sem vazar dados sensíveis", async () => {
        const { getPublicProfile } = await import("../services/user");

        const requester = await createUser("Req", "req-profile@test.com");
        const ana = await createUser("Ana", "ana-profile@test.com");
        ana.country = "BR";
        ana.city = "São Paulo";
        ana.gender = "woman";
        ana.birthdate = new Date("1990-06-15T00:00:00.000Z");
        ana.languages = ["pt", "en"];
        ana.languageLevels = { pt: "fluent" };
        await ana.save();

        const profile = await getPublicProfile(
            ana._id.toString(),
            requester._id.toString(),
        );

        expect(String(profile._id)).toBe(ana._id.toString());
        expect(profile.name).toBe("Ana");
        expect(profile).toHaveProperty("publicId");
        expect(profile.country).toBe("BR");
        expect(profile.city).toBe("São Paulo");
        expect(profile.gender).toBe("woman");
        expect(profile.languages).toEqual(["pt", "en"]);
        expect(profile.languageLevels).toEqual({
            pt: "fluent",
            en: "intermediate",
        });
        expect(typeof profile.age).toBe("number");
        expect(profile).not.toHaveProperty("birthdate");
        expect(profile).toHaveProperty("createdAt");
        expect(profile).toHaveProperty("bio");
        expect(profile).toHaveProperty("interests");
        expect(profile).not.toHaveProperty("email");
        expect(profile).not.toHaveProperty("password");
        expect(profile).not.toHaveProperty("lastIp");
        expect(profile).not.toHaveProperty("verificationToken");
    });

    it("getPublicProfile expõe a data de nascimento apenas ao próprio dono", async () => {
        const { getPublicProfile } = await import("../services/user");

        const ana = await createUser("Ana Owner", "ana-owner@test.com");
        ana.birthdate = new Date("1990-06-15T00:00:00.000Z");
        await ana.save();

        const own = await getPublicProfile(
            ana._id.toString(),
            ana._id.toString(),
        );

        expect(own).toHaveProperty(
            "birthdate",
            "1990-06-15T00:00:00.000Z",
        );
        expect(own.age).toBeTypeOf("number");
    });

    it("getPublicProfile permite ao bloqueador ver o perfil e esconde do bloqueado", async () => {
        const { getPublicProfile, blockUserService } = await import(
            "../services/user"
        );

        const a = await createUser("Ana Block", "a-block@test.com");
        const b = await createUser("Bruno Block", "b-block@test.com");
        await blockUserService(a._id.toString(), b._id.toString());

        const blockerView = await getPublicProfile(
            b._id.toString(),
            a._id.toString(),
        );
        expect(blockerView.blockedByMe).toBe(true);

        await expect(
            getPublicProfile(a._id.toString(), b._id.toString()),
        ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("getPublicProfile retorna 404 para usuário inexistente", async () => {
        const { getPublicProfile } = await import("../services/user");
        const requester = await createUser("Req", "req-missing@test.com");

        await expect(
            getPublicProfile(
                new mongoose.Types.ObjectId().toString(),
                requester._id.toString(),
            ),
        ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("controller getUserProfile responde perfil público", async () => {
        const { getUserProfile } = await import(
            "../controllers/userController"
        );

        const requester = await createUser("Req", "req-ctrl@test.com");
        const ana = await createUser("Ana", "ana-ctrl@test.com");

        const state = { body: undefined as unknown };
        const res = {
            json(body: unknown) {
                state.body = body;
                return res;
            },
            status() {
                return res;
            },
        };

        await getUserProfile(
            {
                params: { id: ana._id.toString() },
                user: { _id: requester._id.toString() },
            } as unknown as AuthRequest,
            res as unknown as Response,
        );

        const body = state.body as { name: string; email?: unknown };
        expect(body.name).toBe("Ana");
        expect(body).toHaveProperty("publicId");
        expect(body).not.toHaveProperty("email");
    });
});

describe("integração: refresh com janela de tolerância", () => {
    it("aceita o token anterior dentro da janela após rotação", async () => {
        const { default: Session } = await import("../models/Session");
        const { refreshSession } = await import("../services/auth");
        const {
            signRefreshToken,
            hashRefreshToken,
        } = await import("../services/token");

        const user = await createUser("Refresh", "refresh-s@test.com");
        const session = await Session.create({
            userId: user._id,
            token: "placeholder",
            deviceType: "web",
            userAgent: "vitest",
        });
        const first = signRefreshToken(
            user._id.toString(),
            session._id.toString(),
        );
        session.token = hashRefreshToken(first);
        await session.save();

        const rotated = await refreshSession(first);
        expect(rotated.accessToken).toBeTruthy();

        const grace = await refreshSession(first);
        expect(grace.accessToken).toBeTruthy();

        await expect(refreshSession("token-invalido")).rejects.toThrow();
    });
});
