import bcrypt from "bcryptjs";
import User from "../models/User";
import Message from "../models/Message";
import Room from "../models/Room";
import Session from "../models/Session";
import PushSubscription from "../models/PushSubscription";
import ReadLog from "../models/ReadLog";
import Post from "../models/Post";
import Comment from "../models/Comment";
import SavedPost from "../models/SavedPost";
import { calculateAge, normalizeLanguageLevels } from "../../../shared/profile";
import { type LanguageCode } from "../../../shared/i18n";
import cloudinary from "../config/cloudinary";
import {
    AppError,
    BadRequestError,
    NotFoundError,
    UnauthorizedError,
    ConflictError,
    ValidationError,
} from "../utils/errors";
import {
    deleteCloudinaryAttachments,
    cloudinaryPublicIdFromUrl,
} from "./cloudinary";
import { enqueueEmail } from "./emailQueue";
import {
    generateSecretToken,
    hashSecretToken,
    VERIFICATION_TOKEN_EXPIRES_MIN,
} from "./token";
import { SALT_ROUNDS, PUBLIC_USER_SELECT, PROFILE_USER_SELECT } from "../constants";
import { logger } from "../config/logger";
import { getSocketIO } from "../config/io";
import { emitForceLogout, removeUserFromRoomRealtime } from "../utils/socket";
import { escapeRegex } from "../utils/regex";
import {
    deletePreferencesForRooms,
    deleteUserPreferences,
} from "./conversationPreference";
import { invalidateRoom } from "../socket/roomCache";
import { quotaSnapshot } from "./messageQuota";
import {
    deleteFriendshipsForUser,
    getFriendshipState,
    removeFriendshipForBlock,
} from "./friendship";
import { cleanupActivityForUser } from "./activity";

const SENSITIVE_SELECT =
    "-password -verificationToken -verificationTokenExpiry -resetToken -resetTokenExpiry -pendingEmailToken -pendingEmailTokenExpiry";

function toSafeUserObject(doc: ReturnType<typeof User.prototype.toObject>) {
    const {
        password: _password,
        verificationToken: _vt,
        verificationTokenExpiry: _vte,
        pendingEmailToken: _pet,
        pendingEmailTokenExpiry: _pete,
        resetToken: _rt,
        resetTokenExpiry: _rte,
        messageQuotaDate,
        messageQuotaUsed,
        ...safeUser
    } = doc;
    return {
        ...safeUser,
        messageQuota: safeUser.verified
            ? null
            : quotaSnapshot({ messageQuotaDate, messageQuotaUsed }),
    };
}

export async function getMe(userId: string) {
    const user = await User.findById(userId).select(SENSITIVE_SELECT).lean();
    if (!user) {
        throw new NotFoundError("User not found.");
    }
    const { messageQuotaDate, messageQuotaUsed, ...safeUser } = user;
    return {
        ...safeUser,
        emailPending: Boolean(user.pendingEmail),
        messageQuota: user.verified
            ? null
            : quotaSnapshot({ messageQuotaDate, messageQuotaUsed }),
    };
}

export async function updatePreferences(
    userId: string,
    language: LanguageCode,
) {
    const user = await User.findByIdAndUpdate(
        userId,
        { $set: { "preferences.language": language } },
        { returnDocument: "after", runValidators: true },
    )
        .select("preferences")
        .lean();

    if (!user) {
        throw new NotFoundError("User not found.");
    }

    return { language: user.preferences?.language ?? language };
}

export async function getUserStatus(userId: string) {
    const user = await User.findById(userId)
        .select("name lastSeen avatar status country")
        .lean();
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    return {
        userId: user._id,
        name: user.name,
        avatar: user.avatar || "",
        status: user.status || "",
        country: user.country || "",
        lastSeen: user.lastSeen,
    };
}

export async function getPublicProfile(userId: string, requesterId: string) {
    const isSelf = requesterId === userId;
    let blockedByMe = false;

    if (!isSelf) {
        const [blockedByMeDoc, blockedMeDoc] = await Promise.all([
            User.exists({ _id: requesterId, blockedUsers: userId }),
            User.exists({ _id: userId, blockedUsers: requesterId }),
        ]);
        if (blockedMeDoc) {
            throw new NotFoundError("User not found.");
        }
        blockedByMe = Boolean(blockedByMeDoc);
    }

    const user = await User.findById(userId)
        .select(PROFILE_USER_SELECT)
        .lean();
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    const { birthdate, ...profile } = user;
    const age = birthdate ? calculateAge(birthdate) : null;
    const languageLevels = normalizeLanguageLevels(
        profile.languages ?? [],
        profile.languageLevels,
    );

    if (!isSelf) {
        return { ...profile, age, languageLevels, blockedByMe, friendship: await getFriendshipState(requesterId, userId) };
    }

    return {
        ...profile,
        age,
        languageLevels,
        blockedByMe,
        friendship: { status: "none" },
        birthdate: birthdate ? birthdate.toISOString() : null,
    };
}

export async function updateProfile(
    userId: string,
    input: { name?: string; email?: string; currentPassword?: string },
) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    let emailChanged = false;
    let confirmationToken = "";

    if (input.name && input.name !== user.name) {
        if (!user.verified) {
            throw new AppError(
                403,
                "EMAIL_NOT_VERIFIED",
                "Please verify your email to edit your profile.",
            );
        }
        user.name = input.name;
    }

    const normalizedEmail = input.email?.toLowerCase();
    const isPendingEmail =
        normalizedEmail && normalizedEmail === user.pendingEmail;
    if (normalizedEmail && normalizedEmail !== user.email && !isPendingEmail) {
        const existingUser = await User.findOne({
            email: normalizedEmail,
            _id: { $ne: userId },
        });
        if (existingUser) {
            throw new BadRequestError("Email is already in use.");
        }

        const isMatch = await bcrypt.compare(
            input.currentPassword || "",
            user.password,
        );
        if (!isMatch) {
            throw new UnauthorizedError("Current password is incorrect.");
        }

        if (!user.verified) {
            const previousEmail = user.email;
            const verificationToken = generateSecretToken();
            user.email = normalizedEmail;
            user.verified = false;
            user.verificationToken = hashSecretToken(verificationToken);
            user.verificationTokenExpiry = new Date(
                Date.now() + VERIFICATION_TOKEN_EXPIRES_MIN * 60 * 1000,
            );
            user.pendingEmail = null;
            user.pendingEmailToken = null;
            user.pendingEmailTokenExpiry = null;
            await user.save();

            enqueueEmail({
                kind: "verification",
                to: normalizedEmail,
                name: user.name,
                token: verificationToken,
                language: user.preferences?.language,
            });

            return {
                ...toSafeUserObject(user.toObject()),
                emailPending: false,
                emailChanged: true,
                previousEmail,
                newEmail: normalizedEmail,
                verificationSent: true,
            };
        }

        confirmationToken = generateSecretToken();
        user.pendingEmail = normalizedEmail;
        user.pendingEmailToken = hashSecretToken(confirmationToken);
        user.pendingEmailTokenExpiry = new Date(
            Date.now() + VERIFICATION_TOKEN_EXPIRES_MIN * 60 * 1000,
        );
        user.verificationToken = null;
        user.verificationTokenExpiry = null;
        emailChanged = true;
    }

    if (user.isModified()) {
        await user.save();
    }

    if (emailChanged) {
        enqueueEmail({
            kind: "emailChange",
            to: user.pendingEmail!,
            name: user.name,
            token: confirmationToken,
            language: user.preferences?.language,
        });
    }

    return {
        ...toSafeUserObject(user.toObject()),
        emailPending: Boolean(user.pendingEmail),
        emailChanged,
        previousEmail: emailChanged ? user.email : undefined,
        newEmail: emailChanged ? user.pendingEmail : undefined,
    };
}

export async function confirmEmailChange(token: string) {
    const user = await User.findOne({
        pendingEmailToken: hashSecretToken(token),
        pendingEmailTokenExpiry: { $gt: new Date() },
    });
    if (!user) {
        throw new ValidationError("Invalid or expired token.");
    }

    if (!user.pendingEmail) {
        throw new ValidationError("No pending email change.");
    }

    const existingUser = await User.findOne({
        email: user.pendingEmail,
        _id: { $ne: user._id },
    });
    if (existingUser) {
        throw new ConflictError("This email is already in use by another account.");
    }

    const previousEmail = user.email;
    user.email = user.pendingEmail;
    user.verified = true;
    user.pendingEmail = null;
    user.pendingEmailToken = null;
    user.pendingEmailTokenExpiry = null;
    try {
        await user.save();
    } catch (error: unknown) {
        if (
            error instanceof Error &&
            "code" in error &&
            (error as { code: number }).code === 11000
        ) {
            throw new ConflictError(
                "This email is already in use by another account.",
            );
        }
        throw error;
    }

    try {
        await Session.deleteMany({ userId: user._id });
        const io = getSocketIO();
        if (io) {
            await emitForceLogout(io, user._id.toString(), "email_changed");
        }
    } catch (error) {
        logger.error(
            { error },
            "failed to force logout after email confirmation",
        );
    }

    return { previousEmail, newEmail: user.email };
}

export async function updateStatus(userId: string, status: string) {
    await User.updateOne({ _id: userId }, { status: status.trim() });
    return status.trim();
}

export async function updateAbout(
    userId: string,
    input: {
        bio: string;
        interests: string[];
        gender?: string;
        birthdate?: string | null;
        country?: string | null;
        city?: string | null;
        languages?: string[];
        languageLevels?: Record<string, string>;
        status?: string;
    },
) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    user.bio = input.bio;
    user.interests = input.interests;
    if (input.gender !== undefined) {
        user.gender = input.gender;
    }
    if (input.birthdate !== undefined) {
        user.birthdate = input.birthdate ? new Date(input.birthdate) : null;
    }
    if (input.country !== undefined) {
        user.country = (input.country ?? "").toUpperCase();
    }
    if (input.city !== undefined) {
        user.city = input.city ?? "";
    }
    if (input.status !== undefined) {
        user.status = input.status.trim();
    }
    if (input.languages !== undefined) {
        user.languages = input.languages;
        user.languageLevels = normalizeLanguageLevels(
            input.languages,
            input.languageLevels ?? user.languageLevels,
        );
    } else if (input.languageLevels !== undefined) {
        user.languageLevels = normalizeLanguageLevels(
            user.languages,
            input.languageLevels,
        );
    }
    await user.save();

    return {
        ...toSafeUserObject(user.toObject()),
        emailPending: Boolean(user.pendingEmail),
    };
}

export async function updateLocation(
    userId: string,
    input: { country?: string | null; city?: string | null },
) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    if (input.country !== undefined) {
        user.country = input.country ?? "";
    }
    if (input.city !== undefined) {
        user.city = input.city ?? "";
    }

    await user.save();

    return {
        ...toSafeUserObject(user.toObject()),
        emailPending: Boolean(user.pendingEmail),
    };
}

export async function updatePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
        throw new UnauthorizedError("Current password is incorrect.");
    }

    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();
}

export async function deleteAccount(userId: string, password: string) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        throw new UnauthorizedError("Incorrect password.");
    }

    const myId = userId;

    const myRooms = await Room.find({ participants: myId })
        .select("_id type participants")
        .lean();
    const myRoomIds = myRooms.map((r) => r._id);
    const groupRoomIds = myRooms
        .filter((r) => r.type === "group")
        .map((r) => String(r._id));

    const dmRooms = myRooms.filter((r) => r.type === "direct");
    const dmIds = dmRooms.map((r) => r._id);

    if (dmIds.length > 0) {
        const dmMessages = await Message.find({ room: { $in: dmIds } })
            .select("attachments")
            .lean();
        await deleteCloudinaryAttachments(
            dmMessages.flatMap((m) => m.attachments ?? []),
        );
        await Message.deleteMany({ room: { $in: dmIds } });
        await Room.deleteMany({ _id: { $in: dmIds } });
    }

    await Room.updateMany(
        { _id: { $in: myRoomIds }, type: "group" },
        { $pull: { participants: myId, admins: myId } },
    );

    for (const roomId of myRoomIds) {
        invalidateRoom(String(roomId));
    }

    const preferenceCleanup = await Promise.allSettled([
        deletePreferencesForRooms(dmIds.map(String)),
        deleteUserPreferences(myId),
    ]);
    for (const result of preferenceCleanup) {
        if (result.status === "rejected") {
            logger.error(
                { userId: myId, error: result.reason },
                "failed to delete user conversation preferences",
            );
        }
    }

    const io = getSocketIO();
    if (io) {
        const detach = async (
            targetUserId: string,
            roomId: string,
            reason: "deleted" | "removed",
        ) => {
            try {
                await removeUserFromRoomRealtime(
                    io,
                    targetUserId,
                    roomId,
                    reason,
                );
            } catch (error) {
                logger.error(
                    { userId: myId, targetUserId, roomId, error },
                    "failed to remove user from conversation room",
                );
            }
        };

        for (const dmRoom of dmRooms) {
            const roomId = String(dmRoom._id);
            const affectedUserIds = new Set(
                (dmRoom.participants ?? []).map((id) => String(id)),
            );
            affectedUserIds.add(myId);
            for (const affectedUserId of affectedUserIds) {
                await detach(affectedUserId, roomId, "deleted");
            }
        }
        for (const roomId of groupRoomIds) {
            await detach(myId, roomId, "removed");
        }
    }

    const myMessages = await Message.find({ sender: myId })
        .select("attachments")
        .lean();
    await deleteCloudinaryAttachments(
        myMessages.flatMap((m) => m.attachments ?? []),
    );
    await Message.deleteMany({ sender: myId });

    await Session.deleteMany({ userId: myId });
    await PushSubscription.deleteMany({ user: myId });
    await ReadLog.deleteMany({ userId: myId });

    const myPosts = await Post.find({
        $or: [{ author: myId }, { profile: myId }],
    })
        .select("_id image")
        .lean();
    const myPostIds = myPosts.map((post) => post._id);

    if (myPostIds.length > 0) {
        await Comment.deleteMany({ post: { $in: myPostIds } });
        await SavedPost.deleteMany({ post: { $in: myPostIds } });
        await deleteCloudinaryAttachments(
            myPosts.flatMap((post) => (post.image ? [post.image] : [])),
        );
        await Post.deleteMany({ _id: { $in: myPostIds } });
    }

    await SavedPost.deleteMany({ user: myId });

    await User.updateMany(
        { blockedUsers: myId },
        { $pull: { blockedUsers: myId } },
    );

    await deleteFriendshipsForUser(myId);
    await cleanupActivityForUser(myId);

    if (user.avatar) {
        const publicId = cloudinaryPublicIdFromUrl(
            user.avatar,
            "chat_app_profilePhoto",
        );
        if (publicId) {
            await cloudinary.uploader.destroy(publicId);
        }
    }

    await User.findByIdAndDelete(myId);

    return { email: user.email };
}

export async function updateAvatar(
    userId: string,
    fileBuffer: Buffer,
    mimetype: string,
) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    if (user.avatar) {
        const publicId = cloudinaryPublicIdFromUrl(
            user.avatar,
            "chat_app_profilePhoto",
        );
        if (publicId) {
            await cloudinary.uploader.destroy(publicId);
        }
    }

    const b64 = Buffer.from(fileBuffer).toString("base64");
    const dataURI = `data:${mimetype};base64,${b64}`;

    const result = await cloudinary.uploader.upload(dataURI, {
        folder: "chat_app_profilePhoto",
        transformation: [{ width: 1024, height: 1024, crop: "fill" }],
    });

    user.avatar = result.secure_url;
    await user.save();

    return toSafeUserObject(user.toObject());
}

export async function removeAvatar(userId: string) {
    const user = await User.findById(userId);
    if (!user) {
        throw new NotFoundError("User not found.");
    }

    if (!user.avatar) {
        throw new BadRequestError("No avatar to remove.");
    }

    const publicId = cloudinaryPublicIdFromUrl(
        user.avatar,
        "chat_app_profilePhoto",
    );
    if (publicId) {
        await cloudinary.uploader.destroy(publicId);
    }

    user.avatar = "";
    await user.save();

    return toSafeUserObject(user.toObject());
}

export async function blockUserService(myId: string, targetId: string) {
    if (targetId === myId.toString()) {
        throw new BadRequestError("You cannot block yourself.");
    }

    const target = await User.findById(targetId).select("_id").lean();
    if (!target) {
        throw new NotFoundError("User not found.");
    }

    const me = await User.findById(myId).select("blockedUsers").lean();
    if (!me) {
        throw new NotFoundError("User not found.");
    }

    const alreadyBlocked = (me.blockedUsers ?? []).some(
        (id) => id.toString() === targetId,
    );
    if (alreadyBlocked) {
        throw new ConflictError("User is already blocked.");
    }

    await User.updateOne(
        { _id: myId },
        { $addToSet: { blockedUsers: targetId } },
    );

    await removeFriendshipForBlock(myId, targetId);
}

export async function unblockUserService(myId: string, targetId: string) {
    await User.updateOne({ _id: myId }, { $pull: { blockedUsers: targetId } });
}

export async function getBlockedUsers(userId: string) {
    const me = await User.findById(userId)
        .populate("blockedUsers", PUBLIC_USER_SELECT)
        .select("blockedUsers")
        .lean();

    return me?.blockedUsers ?? [];
}

export async function searchUsers(
    query: string,
    currentUserId: string,
    limit = 20,
) {
    const trimmed = query.trim();
    const isIdQuery = trimmed.startsWith("#");
    const cleanQuery = trimmed.replace(/^#/, "");

    const me = await User.findById(currentUserId).select("blockedUsers").lean();

    const blocked = new Set(
        (me?.blockedUsers ?? []).map((id) => id.toString()),
    );

    const orFilters: Record<string, unknown>[] = isIdQuery
        ? [
              {
                  publicId: new RegExp(
                      `^${escapeRegex(cleanQuery.toUpperCase())}`,
                  ),
              },
          ]
        : [
              { name: new RegExp(escapeRegex(trimmed), "i") },
              {
                  publicId: new RegExp(
                      `^${escapeRegex(cleanQuery.toUpperCase())}`,
                  ),
              },
          ];

    const users = await User.find({
        _id: { $ne: currentUserId },
        blockedUsers: { $ne: currentUserId },
        $or: orFilters,
    })
        .select(PUBLIC_USER_SELECT)
        .limit(limit)
        .lean();

    return users.filter((u) => !blocked.has(u._id.toString()));
}

export async function getSuggestedUsers(
    currentUserId: string,
    limit = 8,
) {
    const me = await User.findById(currentUserId).select("blockedUsers").lean();
    const blocked = new Set(
        (me?.blockedUsers ?? []).map((id) => id.toString()),
    );

    const dmParticipantIds = await Room.distinct("participants", {
        type: "direct",
        participants: currentUserId,
    });

    const excludeIds = new Set([
        currentUserId,
        ...dmParticipantIds.map((id) => id.toString()),
    ]);

    const users = await User.find({
        _id: { $nin: Array.from(excludeIds) },
        blockedUsers: { $ne: currentUserId },
    })
        .select(PUBLIC_USER_SELECT)
        .sort({ lastSeen: -1 })
        .limit(limit)
        .lean();

    return users.filter((u) => !blocked.has(u._id.toString()));
}
