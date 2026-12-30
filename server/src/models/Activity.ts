import mongoose, { Schema } from "mongoose";
import type { IActivity } from "../types";

export const ACTIVITY_TTL_SECONDS = 90 * 24 * 60 * 60;

const activitySchema = new Schema<IActivity>(
    {
        recipient: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        actor: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        type: {
            type: String,
            enum: ["mention", "reply", "friend_request", "group_added", "missed_call"],
            required: true,
        },
        room: {
            type: Schema.Types.ObjectId,
            ref: "Room",
            default: null,
        },
        message: {
            type: Schema.Types.ObjectId,
            ref: "Message",
            default: null,
        },
        friendship: {
            type: Schema.Types.ObjectId,
            ref: "Friendship",
            default: null,
        },
        callType: {
            type: String,
            enum: ["audio", "video"],
            default: null,
        },
        dedupeKey: {
            type: String,
            required: true,
            maxlength: 160,
        },
        readAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true },
);

activitySchema.index({ recipient: 1, dedupeKey: 1 }, { unique: true });
activitySchema.index({ recipient: 1, createdAt: -1, _id: -1 });
activitySchema.index({ recipient: 1, readAt: 1, createdAt: -1, _id: -1 });
activitySchema.index(
    { createdAt: 1 },
    { expireAfterSeconds: ACTIVITY_TTL_SECONDS },
);

export default mongoose.model<IActivity>("Activity", activitySchema);
