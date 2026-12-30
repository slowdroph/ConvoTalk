import { Router } from "express";
import auth from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
    messagesQuerySchema,
    messageSearchQuerySchema,
    messageSearchAllQuerySchema,
    messageContextSchema,
} from "../validations";
import {
    messageUpload,
    searchMessages,
    searchRoomMessages,
    exportRoom,
    uploadAttachments,
    getRoomMessages,
    getThreadMessages,
    getMessageReadDetails,
    getMessageContext,
} from "../controllers/messageController";

const router = Router();

router.get("/search", auth, validate(messageSearchAllQuerySchema), searchMessages);
router.get(
    "/:roomId/search",
    auth,
    validate(messageSearchQuerySchema),
    searchRoomMessages,
);
router.get("/:roomId/export", auth, exportRoom);
router.get(
    "/:roomId/context",
    auth,
    validate(messageContextSchema),
    getMessageContext,
);
router.get("/:roomId/thread/:messageId", auth, getThreadMessages);
router.get("/:messageId/read-details", auth, getMessageReadDetails);
router.post(
    "/:roomId/attachments",
    auth,
    messageUpload.array("files", 5),
    uploadAttachments,
);
router.get("/:roomId", auth, validate(messagesQuerySchema), getRoomMessages);

export default router;
