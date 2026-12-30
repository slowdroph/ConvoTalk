import mongoose, { Document } from "mongoose";

export interface IUser extends Document {
    name: string;
    email: string;
    publicId: string;
    password: string;
    avatar: string;
    verified: boolean;
    messageQuotaDate: string | null;
    messageQuotaUsed: number;
    verificationToken: string | null;
    verificationTokenExpiry: Date | null;
    pendingEmail: string | null;
    pendingEmailToken: string | null;
    pendingEmailTokenExpiry: Date | null;
    resetToken: string | null;
    resetTokenExpiry: Date | null;
    lastSeen: Date | null;
    lastIp: string | null;
    lastIpAt: Date | null;
    status: string;
    country: string;
    city: string;
    bio: string;
    interests: string[];
    gender: string;
    birthdate: Date | null;
    languages: string[];
    languageLevels: Record<string, string>;
    preferences?: {
        language?: "pt-BR" | "en" | "es" | "fr";
    };
    blockedUsers: IUser["_id"][];
    createdAt: Date;
}

export interface IRoom extends Document {
    name: string;
    description: string;
    type: "group" | "direct";
    visibility: "private" | "public";
    createdBy: IUser["_id"] | null;
    participants: IUser["_id"][];
    admins: IUser["_id"][];
    avatar: string;
    interests: string[];
    lastReadAt: Map<string, Date>;
    lastMessageAt: Date | null;
    pinnedMessages: IPinnedMessage[];
    createdAt: Date;
}

export interface IConversationPreference extends Document {
    userId: IUser["_id"];
    roomId: IRoom["_id"];
    pinnedAt: Date | null;
    mutedAt: Date | null;
    archivedAt: Date | null;
    markedUnreadAt: Date | null;
    revision: number;
    createdAt: Date;
    updatedAt: Date;
}

export interface IPinnedMessage {
    message: IMessage["_id"];
    pinnedBy: IUser["_id"];
    pinnedAt: Date;
}

export interface IMessage extends Document {
    sender: IUser["_id"] | null;
    room: IRoom["_id"];
    content: string;
    type: "text" | "system";
    deleted: boolean;
    deletedFor: IUser["_id"][];
    edited: boolean;
    reactions: Map<string, IUser["_id"][]>;
    attachments: IAttachment[];
    readBy: IUser["_id"][];
    mentions: IUser["_id"][];
    parentMessage: IMessage["_id"] | null;
    clientMessageId: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface IActivity extends Document {
    recipient: IUser["_id"];
    actor: IUser["_id"];
    type: "mention" | "reply" | "friend_request" | "group_added" | "missed_call";
    room: IRoom["_id"] | null;
    message: IMessage["_id"] | null;
    friendship: IFriendship["_id"] | null;
    callType: "audio" | "video" | null;
    dedupeKey: string;
    readAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface IPost extends Document {
    author: IUser["_id"];
    profile: IUser["_id"] | null;
    content: string;
    image: IAttachment | null;
    poll: IPoll | null;
    likes: IUser["_id"][];
    likeCount: number;
    commentCount: number;
    edited: boolean;
    deleted: boolean;
    clientPostId: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface IPollOption {
    _id?: mongoose.Types.ObjectId;
    text: string;
    votes: IUser["_id"][];
}

export interface IPoll {
    options: IPollOption[];
}

export interface IComment extends Document {
    post: IPost["_id"];
    author: IUser["_id"];
    content: string;
    clientCommentId: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface ISavedPost extends Document {
    user: IUser["_id"];
    post: IPost["_id"];
    createdAt: Date;
    updatedAt: Date;
}

export interface IFriendship extends Document {
    userLow: IUser["_id"];
    userHigh: IUser["_id"];
    requester: IUser["_id"];
    recipient: IUser["_id"];
    status: "pending" | "accepted";
    createdAt: Date;
    updatedAt: Date;
}

export interface IAttachment {
    url: string;
    filename: string;
    mimetype: string;
    size: number;
    publicId?: string;
}

export interface OnlineUser {
    userId: string;
    name: string;
    avatar: string;
}

export interface ISession extends Document {
    userId: IUser["_id"];
    token: string;
    previousToken?: string | null;
    previousExpiresAt?: Date | null;
    deviceType: "web" | "mobile" | "desktop" | "unknown";
    userAgent: string;
    ip: string | null;
    deviceLabel: string;
    lastActiveAt: Date;
    createdAt: Date;
}

export interface IReadLog extends Document {
    userId: IUser["_id"];
    sessionId: ISession["_id"];
    messageId: IMessage["_id"];
    roomId: IRoom["_id"];
    readAt: Date;
}

export interface AuthUser {
    _id: string;
    sessionId?: string;
}

export interface IPushSubscription extends Document {
    user: IUser["_id"];
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
    userAgent?: string;
    createdAt: Date;
}

