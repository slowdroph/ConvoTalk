import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import User from "../models/User";
import postRoutes from "../routes/posts";
import { errorHandler } from "../middleware/errorHandler";
import { signAccessToken } from "../services/token";
import { generatePublicId } from "../utils/publicId";
import { startTestDb, stopTestDb, clearTestDb } from "./db";

function createApp() {
    const app = express();
    app.use(express.json());
    app.use("/api/posts", postRoutes);
    app.use(errorHandler);
    return app;
}

async function createUser(name: string, email: string) {
    return User.create({
        name,
        email,
        publicId: generatePublicId(),
        password: "password123",
        verified: true,
    });
}

function token(user: { _id: unknown }) {
    return signAccessToken(String(user._id), "session-1");
}

beforeAll(async () => {
    await startTestDb();
}, 180_000);

afterAll(async () => {
    await stopTestDb();
}, 30_000);

beforeEach(async () => {
    await clearTestDb();
});

describe("rotas de posts", () => {
    it("cobre feed, busca, estatísticas, mídia, curtidas, salvos, enquetes e comentários", async () => {
        const app = createApp();
        const [alice, bob] = await Promise.all([
            createUser("Alice", "alice@test.com"),
            createUser("Bob", "bob@test.com"),
        ]);
        const auth = (req: request.Test, t = token(alice)) =>
            req.set("Authorization", `Bearer ${t}`);

        expect((await request(app).get("/api/posts")).status).toBe(401);
        expect((await auth(request(app).get("/api/posts?limit=10"))).status).toBe(200);
        expect(
            (await auth(request(app).get("/api/posts/trending?limit=5"))).status,
        ).toBe(200);
        expect((await auth(request(app).get("/api/posts/stats/me"))).status).toBe(
            200,
        );

        const created = await auth(request(app).post("/api/posts")).send({
            content: "  Olá mundo  ",
            clientPostId: "post-1",
        });
        expect(created.status).toBe(201);
        expect(created.body.content).toBe("Olá mundo");
        const postId = created.body._id as string;

        const idempotent = await auth(request(app).post("/api/posts")).send({
            content: "Olá mundo",
            clientPostId: "post-1",
        });
        expect(idempotent.body._id).toBe(postId);

        expect(
            (await auth(request(app).post("/api/posts")).send({ content: "  " }))
                .status,
        ).toBe(400);

        const pollPost = await auth(request(app).post("/api/posts"))
            .field("content", "Qual opção?")
            .field("poll", JSON.stringify({ options: ["A", "B"] }));
        expect(pollPost.status).toBe(201);
        expect(pollPost.body.poll.options).toHaveLength(2);
        const pollPostId = pollPost.body._id as string;
        const optionId = pollPost.body.poll.options[0]._id as string;

        const invalidImage = await auth(request(app).post("/api/posts"))
            .field("content", "Imagem")
            .attach("image", Buffer.from("not really png"), {
                filename: "fake.png",
                contentType: "image/png",
            });
        expect(invalidImage.status).toBe(400);
        const unsupportedImage = await auth(request(app).post("/api/posts"))
            .field("content", "Arquivo")
            .attach("image", Buffer.from("texto"), {
                filename: "note.txt",
                contentType: "text/plain",
            });
        expect(unsupportedImage.status).toBe(400);

        expect((await auth(request(app).get(`/api/posts/${postId}`))).status).toBe(
            200,
        );
        expect((await auth(request(app).get("/api/posts/not-an-id"))).status).toBe(
            400,
        );
        expect(
            (await auth(request(app).get("/api/posts/64b7f0f0f0f0f0f0f0f0f0f0")))
                .status,
        ).toBe(404);
        expect(
            (await auth(request(app).get("/api/posts/search?q=Olá"))).status,
        ).toBe(200);
        expect(
            (await auth(request(app).get("/api/posts/search?q=a"))).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).get(`/api/posts/user/${alice._id}?limit=10`),
                )
            ).status,
        ).toBe(200);
        expect(
            (
                await auth(
                    request(app).get(
                        `/api/posts/user/${alice._id}?authored=true`,
                    ),
                )
            ).status,
        ).toBe(200);
        expect(
            (await auth(request(app).get("/api/posts/user/not-an-id"))).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).get(`/api/posts/profile/${alice._id}/stats`),
                )
            ).status,
        ).toBe(200);
        expect(
            (await auth(request(app).get("/api/posts/profile/not-an-id/stats")))
                .status,
        ).toBe(400);

        expect((await auth(request(app).get("/api/posts/saved"))).status).toBe(200);
        expect(
            (await auth(request(app).post(`/api/posts/${postId}/save`))).status,
        ).toBe(200);
        expect((await auth(request(app).get("/api/posts/saved"))).status).toBe(200);
        expect(
            (await auth(request(app).delete(`/api/posts/${postId}/save`))).status,
        ).toBe(200);
        expect(
            (await auth(request(app).post(`/api/posts/${postId}/like`))).status,
        ).toBe(200);
        expect(
            (await auth(request(app).delete(`/api/posts/${postId}/like`))).status,
        ).toBe(200);

        expect(
            (
                await auth(
                    request(app).post(`/api/posts/${pollPostId}/vote`),
                ).send({ optionId })
            ).status,
        ).toBe(200);
        expect(
            (await auth(request(app).delete(`/api/posts/${pollPostId}/vote`)))
                .status,
        ).toBe(200);

        expect(
            (await auth(request(app).get(`/api/posts/${postId}/comments`))).status,
        ).toBe(200);
        const comment = await auth(
            request(app).post(`/api/posts/${postId}/comments`),
        ).send({ content: "  Muito bom  ", clientCommentId: "comment-1" });
        expect(comment.status).toBe(201);
        expect(comment.body.comment.content).toBe("Muito bom");
        const commentId = comment.body.comment._id as string;
        expect(
            (
                await auth(
                    request(app).post(`/api/posts/${postId}/comments`),
                ).send({ content: "   " })
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).delete(
                        `/api/posts/${postId}/comments/not-an-id`,
                    ),
                )
            ).status,
        ).toBe(400);
        expect(
            (
                await auth(
                    request(app).delete(
                        `/api/posts/${postId}/comments/${commentId}`,
                    ),
                    token(bob),
                )
            ).status,
        ).toBe(403);
        expect(
            (
                await auth(
                    request(app).delete(
                        `/api/posts/${postId}/comments/${commentId}`,
                    ),
                )
            ).status,
        ).toBe(200);

        expect(
            (await auth(request(app).delete(`/api/posts/${postId}`))).status,
        ).toBe(204);
        expect(
            (await auth(request(app).delete(`/api/posts/${postId}`))).status,
        ).toBe(404);
        expect(
            (await auth(request(app).delete("/api/posts/not-an-id"))).status,
        ).toBe(400);
    }, 20_000);
});
