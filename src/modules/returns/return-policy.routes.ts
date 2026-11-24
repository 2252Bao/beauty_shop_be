import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { ReturnController } from "./return.controller";

const router = Router();
const controller = new ReturnController();

router.get("/", authenticate, requireRoles("ADMIN", "STORE_MANAGER", "CASHIER"),
  (req, res, next) => controller.getPolicy(req, res, next));
router.put("/", authenticate, requireRoles("ADMIN", "STORE_MANAGER"),
  (req, res, next) => controller.updatePolicy(req, res, next));

export default router;
