import { describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import multer from "multer";
import {
    AppError,
    BadRequestError,
    ConflictError,
    ForbiddenError,
    InvalidCredentialsError,
    NotFoundError,
    UnauthorizedError,
    ValidationError,
    handleError,
    handleMongooseError,
    sendError,
    toAppError,
} from "../utils/errors";
import {
    errorHandler,
    notFoundHandler,
} from "../middleware/errorHandler";

const loggerError = vi.fn();

vi.mock("../config/logger", () => ({
    logger: {
        error: (...args: unknown[]) => loggerError(...args),
        warn: vi.fn(),
        info: vi.fn(),
    },
}));

function appWithError(error: unknown) {
    const app = express();
    app.use(express.json());
    app.use((_req, res, next) => {
        res.setHeader("X-Request-Id", "req-test");
        next();
    });
    app.get("/api/fail", () => {
        throw error;
    });
    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}

describe("error utilities", () => {
    it("mantém AppError existente e converte erros do Mongoose", () => {
        const original = new ConflictError("Conflito");
        expect(toAppError(original)).toBe(original);

        const cast = new mongoose.Error.CastError(
            "ObjectId",
            "abc",
            "roomId",
        );
        const convertedCast = toAppError(cast);
        expect(convertedCast).toBeInstanceOf(ValidationError);
        expect(convertedCast.code).toBe("VALIDATION_ERROR");
        expect(convertedCast.details).toEqual({
            path: "roomId",
            value: "abc",
        });

        const validation = new mongoose.Error.ValidationError();
        validation.addError(
            "name",
            new mongoose.Error.ValidatorError({
                path: "name",
                message: "Nome obrigatório",
            }),
        );
        validation.addError(
            "email",
            new mongoose.Error.ValidatorError({
                path: "email",
                message: "Email inválido",
            }),
        );
        const convertedValidation = toAppError(validation);
        expect(convertedValidation.message).toBe(
            "Nome obrigatório. Email inválido",
        );
        expect(convertedValidation.details).toHaveProperty("fields.name");

        expect(toAppError(new Error("boom"))).toMatchObject({
            statusCode: 500,
            code: "INTERNAL_SERVER_ERROR",
            message: "Internal server error.",
        });
        expect(toAppError("texto")).toMatchObject({
            statusCode: 500,
            code: "INTERNAL_SERVER_ERROR",
        });
    });

    it("encaminha erros operacionais e esconde erros internos nos helpers", () => {
        const statuses: number[] = [];
        const bodies: unknown[] = [];
        const res = {
            status(code: number) {
                statuses.push(code);
                return this;
            },
            json(body: unknown) {
                bodies.push(body);
                return this;
            },
        } as unknown as express.Response;

        handleMongooseError(new Error("raw"), res, "Falha amigável.");
        expect(statuses[statuses.length - 1]).toBe(500);
        expect(bodies[bodies.length - 1]).toEqual({
            success: false,
            error: {
                code: "INTERNAL_SERVER_ERROR",
                message: "Falha amigável.",
            },
        });

        handleMongooseError(
            new mongoose.Error.CastError("ObjectId", "x", "id"),
            res,
            "fallback",
        );
        expect(statuses[statuses.length - 1]).toBe(400);
        expect(bodies[bodies.length - 1]).toMatchObject({
            error: { code: "VALIDATION_ERROR" },
        });

        handleError(
            new NotFoundError("Não encontrado"),
            res,
            "fallback",
        );
        expect(statuses[statuses.length - 1]).toBe(404);
        expect(bodies[bodies.length - 1]).toMatchObject({
            error: { code: "NOT_FOUND", message: "Não encontrado" },
        });

        handleError(new Error("raw"), res, "Falha padrão.");
        expect(statuses[statuses.length - 1]).toBe(500);
        expect(bodies[bodies.length - 1]).toMatchObject({
            error: { message: "Falha padrão." },
        });

        sendError(res, 403, "FORBIDDEN", "Sem acesso", { reason: "role" });
        expect(statuses[statuses.length - 1]).toBe(403);
        expect(bodies[bodies.length - 1]).toEqual({
            success: false,
            error: {
                code: "FORBIDDEN",
                message: "Sem acesso",
                details: { reason: "role" },
            },
        });
    });

    it("constrói classes de erro esperadas", () => {
        expect(new BadRequestError().statusCode).toBe(400);
        expect(new ForbiddenError().code).toBe("FORBIDDEN");
        expect(new UnauthorizedError().code).toBe("UNAUTHORIZED");
        expect(new InvalidCredentialsError().code).toBe(
            "INVALID_CREDENTIALS",
        );
        expect(new AppError(418, "BAD_REQUEST", "Teapot").isOperational).toBe(
            true,
        );
    });
});

describe("middleware de erros", () => {
    it("trata rota inexistente para API e fora da API", async () => {
        const app = appWithError(new Error("unused"));
        const api = await request(app).get("/api/missing");
        expect(api.status).toBe(404);
        expect(api.body).toEqual({
            success: false,
            error: { code: "NOT_FOUND", message: "Route not found." },
        });

        const page = await request(app).get("/missing");
        expect(page.status).toBe(404);
        expect(page.text).toBe("Not Found");
    });

    it("expõe AppError com status, código, detalhes e requestId", async () => {
        const app = appWithError(
            new AppError(503, "AI_UNAVAILABLE", "Indisponível", {
                retry: true,
            }),
        );
        const response = await request(app).get("/api/fail");
        expect(response.status).toBe(503);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: "AI_UNAVAILABLE",
                message: "Indisponível",
                details: { retry: true },
            },
        });
        expect(loggerError).toHaveBeenCalledWith(
            expect.objectContaining({
                requestId: "req-test",
                code: "AI_UNAVAILABLE",
            }),
            "request error",
        );
    });

    it.each([
        [
            new AppError(400, "VALIDATION_ERROR", "Dados inválidos"),
            400,
            "VALIDATION_ERROR",
        ],
    ])("não registra erro operacional 4xx", async (error, status, code) => {
        loggerError.mockClear();
        const response = await request(appWithError(error)).get("/api/fail");
        expect(response.status).toBe(status);
        expect(response.body.error.code).toBe(code);
        expect(loggerError).not.toHaveBeenCalled();
    });

    it("traduz JSON inválido em BAD_REQUEST", async () => {
        const app = express();
        app.use(express.json());
        app.post("/api/json", (_req, res) => res.json({ ok: true }));
        app.use(notFoundHandler);
        app.use(errorHandler);

        const response = await request(app)
            .post("/api/json")
            .set("Content-Type", "application/json")
            .send("{invalid");
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: "BAD_REQUEST",
                message: "Invalid JSON in request body.",
            },
        });
    });

    it("trata MulterError de tamanho e genérico", async () => {
        const tooLarge = await request(
            appWithError(new multer.MulterError("LIMIT_FILE_SIZE")),
        ).get("/api/fail");
        expect(tooLarge.status).toBe(400);
        expect(tooLarge.body.error).toEqual({
            code: "VALIDATION_ERROR",
            message: "File too large.",
        });

        const generic = await request(
            appWithError(new multer.MulterError("LIMIT_UNEXPECTED_FILE")),
        ).get("/api/fail");
        expect(generic.status).toBe(400);
        expect(generic.body.error).toEqual({
            code: "BAD_REQUEST",
            message: "File upload error.",
        });
    });

    it("trata ValidationError e CastError do Mongoose", async () => {
        const validation = new mongoose.Error.ValidationError();
        validation.addError(
            "email",
            new mongoose.Error.ValidatorError({
                path: "email",
                message: "Email inválido",
            }),
        );
        const validationResponse = await request(
            appWithError(validation),
        ).get("/api/fail");
        expect(validationResponse.status).toBe(400);
        expect(validationResponse.body.error.code).toBe("VALIDATION_ERROR");
        expect(validationResponse.body.error.message).toBe("Email inválido");
        expect(validationResponse.body.error.details).toHaveProperty(
            "fields.email",
        );

        const castResponse = await request(
            appWithError(new mongoose.Error.CastError("ObjectId", "x", "id")),
        ).get("/api/fail");
        expect(castResponse.status).toBe(400);
        expect(castResponse.body.error).toEqual({
            code: "INVALID_ID",
            message: "Invalid data format.",
        });
    });

    it("trata ValidationError convertido e erros desconhecidos", async () => {
        const app = appWithError(new ValidationError("Inválido", { a: 1 }));
        const converted = await request(app).get("/api/fail");
        expect(converted.status).toBe(400);
        expect(converted.body.error).toEqual({
            code: "VALIDATION_ERROR",
            message: "Inválido",
            details: { a: 1 },
        });

        loggerError.mockClear();
        const unknown = await request(
            appWithError(new Error("falha crua")),
        ).get("/api/fail");
        expect(unknown.status).toBe(500);
        expect(unknown.body).toEqual({
            success: false,
            error: {
                code: "INTERNAL_SERVER_ERROR",
                message: "Internal server error.",
            },
        });
        expect(loggerError).toHaveBeenCalledWith(
            expect.objectContaining({
                requestId: "req-test",
                error: expect.any(Error),
            }),
            "unhandled error",
        );
    });
});
