import mongoose, { Schema } from "mongoose";
import type { IFriendship } from "../types";

const friendshipSchema = new Schema<IFriendship>(
    {
        userLow: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        userHigh: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        requester: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        recipient: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        status: {
            type: String,
            enum: ["pending", "accepted"],
            default: "pending",
        },
    },
    { timestamps: true },
);

friendshipSchema.index({ userLow: 1, userHigh: 1 }, { unique: true });
friendshipSchema.index({ recipient: 1, status: 1 });
friendshipSchema.index({ requester: 1, status: 1 });

export default mongoose.model<IFriendship>("Friendship", friendshipSchema);