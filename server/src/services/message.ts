import mongoose from "mongoose";
import Message from "../models/Message";
import Room from "../models/Room";
import User from "../models/User";
import ReadLog from "../models/ReadLog";
import { IMessage } from "../types";
import {
    ForbiddenError,
    NotFoundError,
    ValidationError,
} from "../utils/errors";
import { escapeRegex } from "../utils/regex";
import cloudinary from "../config/cloudinary";
import { logger } from "../config/logger";
import {
    generateConversationPdf,
    createConversationPdfWriter,
} from "./export";
import { SENDER_USER_SELECT } from "../constants";
import { objectId } from "../validations";
import { areUsersBlocked } from "../utils/blocked";
import type { MessagePayload } from "../../../shared/types";

export const POPULATE_SENDER = `sender ${SENDER_USER_SELECT}`;

export const POPULATE_PARENT = {
    path: "parentMessage",
    select: "sender content attachments deleted",
    populate: { path: "sender", select: SENDER_USER_SELECT },
};

export async function findMessageWithSenders(
    id: string,
): Promise<IMessage | null> {
    return Message.findById(id)
        .populate(POPULATE_SENDER)
        .populate(POPULATE_PARENT)
        .lean();
}

export async function searchMessagesGlobally(
    query: string,
    userId: string,
    limit?: number,
) {
    const escaped = escapeRegex(query);
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const messages = await Message.aggregate([
        {
            $lookup: {
                from: "rooms",
                localField: "room",
                foreignField: "_id",
                as: "room",
            },
        },
        { $unwind: "$room" },
        {
            $match: {
                "room.participants": userObjectId,
                deleted: { $ne: true },
                content: { $regex: escaped, $options: "i" },
            },
        },
        { $sort: { createdAt: -1, _id: -1 } },
        { $limit: Number(limit) || 20 },
        {
            $project: {
                content: 1,
                createdAt: 1,
                sender: 1,
                type: 1,
                room: {
                    _id: "$room._id",
                    name: "$room.name",
                    type: "$room.type",
                },
            },
        },
    ]);

    const roomIds = [...new Set(messages.map((m) => m.room._id))];
    const users = await User.find({
        _id: { $in: messages.filter((m) => m.sender).map((m) => m.sender) },
    })
        .select(SENDER_USER_SELECT)
        .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    const result = messages
        .filter((m) => m.sender == null || userMap.has(m.sender.toString()))
        .map((m) => ({
            ...m,
            sender: m.sender
                ? (userMap.get(m.sender.toString()) ?? null)
                : null,
            room: {
                _id: m.room._id,
                name: m.room.name,
                type: m.room.type,
            },
        }))
        .sort((a, b) => {
            const aTime = new Date(a.createdAt).getTime();
            const bTime = new Date(b.createdAt).getTime();
            return bTime - aTime;
        });

    return { messages: result, roomIds };
}

export async function searchRoomMessages(
    roomId: string,
    query: string,
    filter: "all" | "mentions",
    limit: number,
    userId: string,
) {
    const room = await Room.findById(roomId).select("participants").lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (
        !room.participants.some(
            (p) => p.toString() === userId.toString(),
        )
    ) {
        throw new ForbiddenError("Acesso negado.");
    }

    let mongoQuery: Record<string, unknown> = {
        room: roomId,
        deleted: { $ne: true },
    };

    if (filter === "mentions") {
        mongoQuery.mentions = userId;
        if (query && query.trim()) {
            const escaped = escapeRegex(query);
            mongoQuery.content = { $regex: escaped, $options: "i" };
        }
    } else {
        if (!query || !query.trim()) {
            throw new ValidationError("Search term is required.");
        }
        const escaped = escapeRegex(query);
        mongoQuery.content = { $regex: escaped, $options: "i" };
    }

    const messages = await Message.find(mongoQuery)
        .sort({ createdAt: -1 })
        .limit(limit ?? 20)
        .populate("sender", SENDER_USER_SELECT)
        .lean();

    return messages
        .filter((m) => m.sender != null)
        .sort((a, b) => {
            const aTime = new Date(a.createdAt).getTime();
            const bTime = new Date(b.createdAt).getTime();
            return aTime - bTime;
        });
}

export async function getRoomMessages(
    roomId: string,
    userId: string,
    opts: { limit: number; before?: string; beforeId?: string },
) {
    const room = await Room.findById(roomId)
        .select("type participants")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (
        !room.participants.some(
            (p) => p.toString() === userId.toString(),
        )
    ) {
        throw new ForbiddenError("Acesso negado.");
    }

    const query: Record<string, unknown> = {
        room: roomId,
        deletedFor: { $ne: userId },
    };
    if (opts.before) {
        if (opts.beforeId) {
            query.$or = [
                { createdAt: { $lt: new Date(opts.before) } },
                { createdAt: new Date(opts.before), _id: { $lt: opts.beforeId } },
            ];
        } else {
            query.createdAt = { $lt: new Date(opts.before) };
        }
    }

    const safeLimit = Number(opts.limit) || 50;

    const messages = await Message.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .limit(safeLimit + 1)
        .populate("sender", SENDER_USER_SELECT)
        .populate(POPULATE_PARENT)
        .lean();

    const hasMore = messages.length > safeLimit;
    const result = messages.slice(0, safeLimit).reverse();

    return { messages: result, hasMore };
}

export async function getThreadReplies(
    roomId: string,
    messageId: string,
    userId: string,
) {
    const room = await Room.findById(roomId)
        .select("participants")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (
        !room.participants.some(
            (p) => p.toString() === userId.toString(),
        )
    ) {
        throw new ForbiddenError("Acesso negado.");
    }

    const parent = await Message.findOne({
        _id: messageId,
        room: roomId,
    }).lean();
    if (!parent) {
        throw new NotFoundError("Message not found.");
    }

    const replies = await Message.find({
        parentMessage: messageId,
        room: roomId,
        deleted: { $ne: true },
        deletedFor: { $ne: userId },
    })
        .sort({ createdAt: 1, _id: 1 })
        .populate("sender", SENDER_USER_SELECT)
        .populate(POPULATE_PARENT)
        .lean();

    return replies;
}

export async function getMessageReadDetails(messageId: string, userId: string) {
    const message = await Message.findById(messageId).lean();
    if (!message) {
        throw new NotFoundError("Message not found.");
    }

    const room = await Room.findById(message.room)
        .select("participants")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    const isParticipant = room.participants.some(
        (p) => p.toString() === userId,
    );
    if (!isParticipant) {
        throw new ForbiddenError("You do not have access to this message.");
    }

    const readLogs = await ReadLog.find({ messageId })
        .populate("userId", "name avatar")
        .sort({ readAt: -1 })
        .lean();

    return readLogs.map((log) => {
        const user = log.userId as unknown as { _id?: { toString(): string }; name?: string; avatar?: string };
        return {
            userId: user._id?.toString() || (log.userId as unknown as { toString(): string }).toString(),
            name: user.name || "User",
            avatar: user.avatar || "",
            readAt: log.readAt.toISOString(),
            sessionId: log.sessionId.toString(),
        };
    });
}

export async function uploadAttachments(
    roomId: string,
    userId: string,
    files: Express.Multer.File[],
) {
    const parsedRoomId = (await import("../validations")).objectId.safeParse(roomId);
    if (!parsedRoomId.success) {
        throw new ValidationError("Invalid room.");
    }

    const room = await Room.findById(parsedRoomId.data)
        .select("participants")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (
        !room.participants.some(
            (p) => p.toString() === userId.toString(),
        )
    ) {
        throw new ForbiddenError("Acesso negado.");
    }

    const uploaded: {
        url: string;
        filename: string;
        mimetype: string;
        size: number;
        publicId: string;
    }[] = [];
    for (const file of files) {
        const b64 = Buffer.from(file.buffer).toString("base64");
        const dataURI = `data:${file.mimetype};base64,${b64}`;
        const result = await cloudinary.uploader.upload(dataURI, {
            folder: "chat_app_attachments",
            resource_type: file.mimetype.startsWith("image/")
                ? "image"
                : "raw",
        });
        uploaded.push({
            url: result.secure_url,
            publicId: result.public_id,
            filename: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
        });
    }

    return uploaded;
}

export async function exportRoomToPdf(
    roomId: string,
    userId: string,
    res: import("express").Response,
) {
    const parsedRoomId = (await import("../validations")).objectId.safeParse(roomId);
    if (!parsedRoomId.success) {
        throw new ValidationError("Invalid room.");
    }

    const room = await Room.findById(parsedRoomId.data)
        .select("name type participants")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    if (
        !room.participants.some(
            (p) => p.toString() === userId.toString(),
        )
    ) {
        throw new ForbiddenError("Acesso negado.");
    }

    const users = await User.find({ _id: { $in: room.participants } })
        .select("name")
        .lean();

    const roomTitle =
        room.type === "group" && room.name
            ? room.name
            : users
                  .map((u) => u.name)
                  .filter(Boolean)
                  .join(" e ") || "Conversa";

    const participantsLabel = `${users.length} participante${users.length === 1 ? "" : "s"}: ${users
        .map((u) => u.name)
        .join(", ")}`;

    const messageCount = await Message.countDocuments({
        room: parsedRoomId.data,
    });

    const safeTitle =
        roomTitle
            .replace(/[^\w\- ]+/g, "")
            .replace(/\s+/g, "-")
            .slice(0, 40) || "conversa";
    const filename = `conversa-${safeTitle}-${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
    );

    const { doc, writeMessage, end } = createConversationPdfWriter({
        roomTitle,
        participantsLabel,
        messageCount,
        exportedAt: new Date(),
    });
    doc.pipe(res);

    const BATCH = 500;
    let lastId: string | null = null;
    for (;;) {
        const query: Record<string, unknown> = { room: parsedRoomId.data };
        if (lastId) query._id = { $gt: lastId };
        const messages = await Message.find(query)
            .sort({ _id: 1 })
            .limit(BATCH)
            .populate("sender", SENDER_USER_SELECT)
            .lean();

        if (messages.length === 0) break;

        for (const m of messages) {
            if (!m.sender) continue;
            await writeMessage({
                senderName: (m.sender as unknown as { name: string }).name,
                content: m.content,
                createdAt: m.createdAt,
                deleted: m.deleted,
                attachments: m.attachments?.map((a) => ({
                    url: a.url,
                    filename: a.filename,
                    mimetype: a.mimetype,
                    size: a.size,
                })),
            });
        }
        lastId = (
            messages[messages.length - 1] as unknown as {
                _id: { toString(): string };
            }
        )._id.toString();
    }
    end();
}

export async function getMessageContext(
    roomId: string,
    messageId: string,
    userId: string,
) {
    const parsedRoomId = objectId.safeParse(roomId);
    const parsedMessageId = objectId.safeParse(messageId);
    if (!parsedRoomId.success || !parsedMessageId.success) {
        throw new ValidationError("Invalid parameters.");
    }

    const room = await Room.findById(parsedRoomId.data)
        .select("type participants name avatar")
        .lean();
    if (!room) {
        throw new NotFoundError("Room not found.");
    }

    const isParticipant = room.participants.some(
        (p) => p.toString() === userId.toString(),
    );
    if (!isParticipant) {
        throw new ForbiddenError("Acesso negado.");
    }

    if (room.type === "direct") {
        const otherId = room.participants
            .map((p) => p.toString())
            .find((id) => id !== userId.toString());
        if (otherId && (await areUsersBlocked(userId.toString(), otherId))) {
            throw new NotFoundError("Room not found.");
        }
    }

    const target = await Message.findOne({
        _id: parsedMessageId.data,
        room: parsedRoomId.data,
        deleted: { $ne: true },
        deletedFor: { $ne: userId },
        type: { $ne: "system" },
    })
        .populate("sender", SENDER_USER_SELECT)
        .populate(POPULATE_PARENT)
        .lean();
    if (!target) {
        throw new NotFoundError("Message not found.");
    }

    const visibility = {
        room: parsedRoomId.data,
        deletedFor: { $ne: userId },
        deleted: { $ne: true },
        type: { $ne: "system" as const },
    };

    const [olderFetched, newerFetched] = await Promise.all([
        Message.find({
            ...visibility,
            $or: [
                { createdAt: { $lt: target.createdAt } },
                {
                    createdAt: target.createdAt,
                    _id: { $lt: target._id },
                },
            ],
        })
            .sort({ createdAt: -1, _id: -1 })
            .limit(26)
            .populate("sender", SENDER_USER_SELECT)
            .populate(POPULATE_PARENT)
            .lean(),
        Message.find({
            ...visibility,
            $or: [
                { createdAt: { $gt: target.createdAt } },
                {
                    createdAt: target.createdAt,
                    _id: { $gt: target._id },
                },
            ],
        })
            .sort({ createdAt: 1, _id: 1 })
            .limit(26)
            .populate("sender", SENDER_USER_SELECT)
            .populate(POPULATE_PARENT)
            .lean(),
    ]);

    const hasMoreOlder = olderFetched.length > 25;
    const hasMoreNewer = newerFetched.length > 25;
    const older = olderFetched.slice(0, 25).reverse();
    const newer = newerFetched.slice(0, 25);

    return {
        messages: [...older, target, ...newer] as unknown as MessagePayload[],
        hasMoreOlder,
        hasMoreNewer,
    };
}
