import { Router } from "express";
import auth from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
    friendParamsSchema,
    friendUserParamsSchema,
    friendListQuerySchema,
    friendRequestsQuerySchema,
    friendStatesQuerySchema,
} from "../validations";
import {
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    cancelFriendRequest,
    removeFriend,
    listFriends,
    listFriendRequests,
    getFriendshipStates,
    getFriendshipState,
} from "../controllers/friendController";

const router = Router();

router.get("/", auth, validate(friendListQuerySchema), listFriends);
router.get(
    "/requests",
    auth,
    validate(friendRequestsQuerySchema),
    listFriendRequests,
);
router.get(
    "/states",
    auth,
    validate(friendStatesQuerySchema),
    getFriendshipStates,
);
router.post("/requests", auth, sendFriendRequest);
router.post(
    "/requests/:id/accept",
    auth,
    validate(friendParamsSchema),
    acceptFriendRequest,
);
router.post(
    "/requests/:id/reject",
    auth,
    validate(friendParamsSchema),
    rejectFriendRequest,
);
router.delete(
    "/requests/:id",
    auth,
    validate(friendParamsSchema),
    cancelFriendRequest,
);
router.get(
    "/:userId/state",
    auth,
    validate(friendUserParamsSchema),
    getFriendshipState,
);
router.delete(
    "/:userId",
    auth,
    validate(friendUserParamsSchema),
    removeFriend,
);

export default router;