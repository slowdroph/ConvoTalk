import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import * as roomService from "../services/room";
import * as conversationPreferenceService from "../services/conversationPreference";
import { getHttpClientIp } from "../utils/clientIp";
import { audit } from "../utils/audit";
import { handleError } from "../utils/errors";

function getParamId(raw: unknown): string {
    const id = Array.isArray(raw) ? raw[0] : raw;
    return id;
}

export async function listRooms(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const result = await roomService.getRoomsWithMeta(req.user!._id);
        res.json(result);
    } catch (error) {
        handleError(error, res, "Failed to list rooms.");
    }
}

export async function createDirectRoom(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const { room, created } = await roomService.createDirectRoom(
            req.user!._id,
            req.body.userId,
        );
        audit({
            action: "room.create_direct",
            actorId: req.user!._id.toString(),
            targetId: req.body.userId,
            ip: getHttpClientIp(req),
            details: {
                roomId: (
                    room as { _id: { toString(): string } }
                )._id.toString(),
            },
        });
        res.status(created ? 201 : 200).json(room);
    } catch (error) {
        handleError(error, res, "Failed to create conversation.");
    }
}

export async function createGroupRoom(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const { name, description, participantIds, visibility, interests } =
            req.body;
        const populated = await roomService.createGroupRoom(
            req.user!._id,
            name,
            description,
            participantIds,
            visibility,
            interests,
        );
        audit({
            action: "room.create_group",
            actorId: req.user!._id.toString(),
            ip: getHttpClientIp(req),
            details: {
                roomId: (
                    populated as { _id: { toString(): string } }
                )._id.toString(),
                name,
                memberCount: participantIds.length,
                visibility,
            },
        });
        res.status(201).json(populated);
    } catch (error) {
        handleError(error, res, "Failed to create group.");
    }
}

export async function updateGroupRoom(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const updates: {
            name?: string;
            description?: string;
            interests?: string[];
        } = {};
        if (req.body.name !== undefined) updates.name = req.body.name;
        if (req.body.description !== undefined)
            updates.description = req.body.description;
        if (req.body.interests !== undefined)
            updates.interests = req.body.interests;

        const updated = await roomService.updateGroupRoom(
            id,
            req.user!._id,
            updates,
        );
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to edit group.");
    }
}

export async function addMember(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const { userId: newMemberId } = req.body;

        const updated = await roomService.addMemberToRoom(
            id,
            req.user!._id,
            newMemberId,
        );
        audit({
            action: "room.add_member",
            actorId: req.user!._id.toString(),
            targetId: newMemberId,
            ip: getHttpClientIp(req),
            details: { roomId: id },
        });
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to add member.");
    }
}

export async function removeMember(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const { userId: removeId } = req.params as unknown as {
            userId: string;
        };

        const updated = await roomService.removeMemberFromRoom(
            id,
            req.user!._id,
            removeId,
        );
        audit({
            action: "room.remove_member",
            actorId: req.user!._id.toString(),
            targetId: removeId,
            ip: getHttpClientIp(req),
            details: { roomId: id },
        });
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to remove member.");
    }
}

export async function deleteRoom(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const result = await roomService.deleteRoomService(id, req.user!._id);
        audit({
            action: "room.delete",
            actorId: req.user!._id.toString(),
            ip: getHttpClientIp(req),
            details: { roomId: id, type: result.type },
        });
        res.json({ message: "Conversation deleted successfully." });
    } catch (error) {
        handleError(error, res, "Failed to delete conversation.");
    }
}

export async function addAdmin(req: AuthRequest, res: Response): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const { userId: newAdminId } = req.body;

        const updated = await roomService.addAdminToRoom(
            id,
            req.user!._id,
            newAdminId,
        );
        audit({
            action: "room.add_admin",
            actorId: req.user!._id.toString(),
            targetId: newAdminId,
            ip: getHttpClientIp(req),
            details: { roomId: id },
        });
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to set admin.");
    }
}

export async function removeAdmin(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const { userId: removeAdminId } = req.params as unknown as {
            userId: string;
        };

        const updated = await roomService.removeAdminFromRoom(
            id,
            req.user!._id,
            removeAdminId,
        );
        audit({
            action: "room.remove_admin",
            actorId: req.user!._id.toString(),
            targetId: removeAdminId,
            ip: getHttpClientIp(req),
            details: { roomId: id },
        });
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to remove admin.");
    }
}

export async function updateGroupVisibility(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const updated = await roomService.updateGroupVisibility(
            id,
            req.user!._id,
            req.body.visibility,
        );
        audit({
            action: "room.update_visibility",
            actorId: req.user!._id.toString(),
            ip: getHttpClientIp(req),
            details: { roomId: id, visibility: req.body.visibility },
        });
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to change group visibility.");
    }
}

export async function listPublicRooms(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const { q, interests, activeWithin, sort, page, limit } =
            req.query as unknown as {
                q: string;
                interests?: string[];
                activeWithin?: "24h" | "7d" | "30d";
                sort: "active" | "popular" | "new" | "name";
                page: number;
                limit: number;
            };
        const result = await roomService.getPublicRooms(req.user!._id, {
            q,
            interests,
            activeWithin,
            sort,
            page,
            limit,
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Failed to list public groups.");
    }
}

export async function getPublicRoomPreview(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const preview = await roomService.getPublicRoomPreview(
            id,
            req.user!._id,
        );
        res.json(preview);
    } catch (error) {
        handleError(error, res, "Failed to load group preview.");
    }
}

export async function joinPublicRoom(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const result = await roomService.joinPublicRoom(id, req.user!._id);
        audit({
            action: "room.join_public",
            actorId: req.user!._id.toString(),
            ip: getHttpClientIp(req),
            details: { roomId: id, alreadyMember: result.alreadyMember },
        });
        res.json(result);
    } catch (error) {
        handleError(error, res, "Failed to join group.");
    }
}

export async function leaveGroupRoom(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const updated = await roomService.leaveGroupRoom(id, req.user!._id);
        audit({
            action: "room.leave",
            actorId: req.user!._id.toString(),
            ip: getHttpClientIp(req),
            details: { roomId: id },
        });
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to leave group.");
    }
}

export async function updateGroupAvatar(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);

        if (!req.file) {
            const { BadRequestError } = await import("../utils/errors");
            throw new BadRequestError("No image provided.");
        }

        const updated = await roomService.updateGroupAvatar(
            id,
            req.user!._id,
            req.file.buffer,
            req.file.mimetype,
        );
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to update group avatar.");
    }
}

export async function removeGroupAvatar(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const updated = await roomService.removeGroupAvatarService(
            id,
            req.user!._id,
        );
        res.json(updated);
    } catch (error) {
        handleError(error, res, "Failed to remove group avatar.");
    }
}

export async function updateConversationPreferences(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const state =
            await conversationPreferenceService.updateConversationPreferences(
                req.user!._id,
                id,
                req.body,
            );
        res.json(state);
    } catch (error) {
        handleError(error, res, "Failed to update conversation preferences.");
    }
}

export async function markConversationRead(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const state = await conversationPreferenceService.markConversationRead(
            req.user!._id,
            id,
        );
        res.json(state);
    } catch (error) {
        handleError(error, res, "Failed to mark conversation as read.");
    }
}

export async function markConversationUnread(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const state =
            await conversationPreferenceService.markConversationUnread(
                req.user!._id,
                id,
            );
        res.json(state);
    } catch (error) {
        handleError(error, res, "Failed to mark conversation as unread.");
    }
}

export async function getPinnedMessages(
    req: AuthRequest,
    res: Response,
): Promise<void> {
    try {
        const id = getParamId(req.params.id);
        const result = await roomService.getPinnedMessages(id, req.user!._id);
        res.json({ pinnedMessages: result });
    } catch (error) {
        handleError(error, res, "Failed to fetch pinned messages.");
    }
}
