import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { LoyaltyController } from "./loyalty.controller";

const router = Router();
const controller = new LoyaltyController();

router.use(authenticate);

// Contract UC-CUS-09: ADMIN, STORE_MANAGER
router.get("/", requirePermission("LOYALTY_MANAGE"), (req, res, next) => controller.getConfig(req, res, next));
router.put("/", requirePermission("LOYALTY_MANAGE"), (req, res, next) => controller.updateConfig(req, res, next));

export default router;
