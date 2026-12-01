import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { objectId } from "../validations";
import * as friendshipService from "../services/friendship";
import { getHttpClientIp } from "../utils/clientIp";
import { audit } from "../utils/audit";
import { ValidationError, handleError } from "../utils/errors";

export async function sendFriendRequest(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const parsed = objectId.safeParse(req.body.userId);
        if (!parsed.success) {
            throw new ValidationError("ID inválido.");
        }
        const result = await friendshipService.sendFriendRequest(
            req.user!._id,
            parsed.data,
        );
        audit({
            action: "friend.request",
            actorId: req.user!._id.toString(),
            targetId: parsed.data,
            ip: getHttpClientIp(req),
        });
        res.status(result.created ? 201 : 200).json(result);
    } catch (error) {
        handleError(error, res, "Erro ao enviar solicitação de amizade.");
    }
}

export async function acceptFriendRequest(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const parsed = objectId.safeParse(req.params.id);
        if (!parsed.success) {
            throw new ValidationError("ID inválido.");
        }
        const result = await friendshipService.acceptFriendRequest(
            req.user!._id,
            parsed.data,
        );
        audit({
            action: "friend.accept",
            actorId: req.user!._id.toString(),
            targetId: parsed.data,
            ip: getHttpClientIp(req),
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Erro ao aceitar solicitação de amizade.");
    }
}

export async function rejectFriendRequest(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const parsed = objectId.safeParse(req.params.id);
        if (!parsed.success) {
            throw new ValidationError("ID inválido.");
        }
        const result = await friendshipService.rejectFriendRequest(
            req.user!._id,
            parsed.data,
        );
        audit({
            action: "friend.reject",
            actorId: req.user!._id.toString(),
            targetId: parsed.data,
            ip: getHttpClientIp(req),
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Erro ao rejeitar solicitação de amizade.");
    }
}

export async function cancelFriendRequest(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const parsed = objectId.safeParse(req.params.id);
        if (!parsed.success) {
            throw new ValidationError("ID inválido.");
        }
        const result = await friendshipService.cancelFriendRequest(
            req.user!._id,
            parsed.data,
        );
        audit({
            action: "friend.cancel",
            actorId: req.user!._id.toString(),
            targetId: parsed.data,
            ip: getHttpClientIp(req),
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Erro ao cancelar solicitação de amizade.");
    }
}

export async function removeFriend(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const parsed = objectId.safeParse(req.params.userId);
        if (!parsed.success) {
            throw new ValidationError("ID inválido.");
        }
        const result = await friendshipService.removeFriend(
            req.user!._id,
            parsed.data,
        );
        audit({
            action: "friend.remove",
            actorId: req.user!._id.toString(),
            targetId: parsed.data,
            ip: getHttpClientIp(req),
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Erro ao remover amizade.");
    }
}

export async function listFriends(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const query = req.query as unknown as friendshipService.FriendListQuery;
        const result = await friendshipService.listFriends(
            req.user!._id,
            query,
        );
        res.json(result);
    } catch (error) {
        handleError(error, res, "Erro ao buscar amigos.");
    }
}

export async function listFriendRequests(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const direction =
            (req.query as unknown as { direction?: "incoming" | "outgoing" })
                .direction ?? "incoming";
        const result = await friendshipService.listFriendRequests(
            req.user!._id,
            direction,
        );
        res.json(result);
    } catch (error) {
        handleError(error, res, "Erro ao buscar solicitações de amizade.");
    }
}

export async function getFriendshipStates(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const raw = (req.query as unknown as { ids?: string }).ids ?? "";
        const ids = raw
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean);
        const states = await friendshipService.getFriendshipStates(
            req.user!._id,
            ids,
        );
        res.json({ states });
    } catch (error) {
        handleError(error, res, "Erro ao buscar estado de amizade.");
    }
}

export async function getFriendshipState(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const parsed = objectId.safeParse(req.params.userId);
        if (!parsed.success) {
            throw new ValidationError("ID inválido.");
        }
        const friendship = await friendshipService.getFriendshipState(
            req.user!._id,
            parsed.data,
        );
        res.json({ friendship });
    } catch (error) {
        handleError(error, res, "Erro ao buscar estado de amizade.");
    }
}
