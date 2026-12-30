import { Router } from "express";
import auth from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
    activityListQuerySchema,
    activityReadBodySchema,
    activityUnreadQuerySchema,
} from "../validations";
import {
    getActivityUnreadCount,
    listActivity,
    markActivityRead,
} from "../controllers/activityController";

const router = Router();

router.get(
    "/unread-count",
    auth,
    validate(activityUnreadQuerySchema),
    getActivityUnreadCount,
);
router.get("/", auth, validate(activityListQuerySchema), listActivity);
router.post(
    "/read",
    auth,
    validate(activityReadBodySchema),
    markActivityRead,
);

export default router;
