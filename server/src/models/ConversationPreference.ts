import mongoose, { Schema } from "mongoose";
import type { IConversationPreference } from "../types";

const conversationPreferenceSchema = new Schema<IConversationPreference>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        roomId: {
            type: Schema.Types.ObjectId,
            ref: "Room",
            required: true,
        },
        pinnedAt: {
            type: Date,
            default: null,
        },
        mutedAt: {
            type: Date,
            default: null,
        },
        archivedAt: {
            type: Date,
            default: null,
        },
        markedUnreadAt: {
            type: Date,
            default: null,
        },
        revision: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { timestamps: true },
);

conversationPreferenceSchema.index({ userId: 1, roomId: 1 }, { unique: true });

export default mongoose.model<IConversationPreference>(
    "ConversationPreference",
    conversationPreferenceSchema,
);
