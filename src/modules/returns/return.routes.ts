import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { ReturnController } from "./return.controller";

const router = Router();
const controller = new ReturnController();
const cashierOnly = [authenticate, requireRoles("CASHIER")];

router.get("/", authenticate, requireRoles("ADMIN", "STORE_MANAGER", "CASHIER"),
  (req, res, next) => controller.list(req, res, next));
router.get("/export", authenticate, requireRoles("ADMIN", "STORE_MANAGER", "CASHIER"),
  (req, res, next) => controller.export(req, res, next));
router.post("/", ...cashierOnly, (req, res, next) => controller.create(req, res, next));
router.get("/:returnCode", authenticate, requireRoles("ADMIN", "STORE_MANAGER", "CASHIER"),
  (req, res, next) => controller.getByCode(req, res, next));
router.post("/:returnCode/approval", authenticate, requireRoles("LEAD_CASHIER", "STORE_MANAGER", "ADMIN"),
  (req, res, next) => controller.decide(req, res, next));
router.post("/:returnCode/refund-otp", ...cashierOnly,
  (req, res, next) => controller.requestRefundOtp(req, res, next));
router.post("/:returnCode/refund", ...cashierOnly,
  (req, res, next) => controller.refund(req, res, next));

export default router;
