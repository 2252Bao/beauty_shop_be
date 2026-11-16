import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { LoyaltyController } from "./loyalty.controller";

const router = Router();
const controller = new LoyaltyController();

router.put("/", authenticate, requireRoles("ADMIN", "STORE_MANAGER"), (req, res, next) =>
  controller.updateConfig(req, res, next),
);

export default router;
