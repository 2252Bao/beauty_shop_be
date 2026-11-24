import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { ShiftController } from "./shift.controller";

const router = Router();
const controller = new ShiftController();

router.get("/current", authenticate, requireRoles("CASHIER"),
  (req, res, next) => controller.getCurrent(req, res, next));
router.post("/open", authenticate, requireRoles("CASHIER"),
  (req, res, next) => controller.open(req, res, next));
router.get("/", authenticate, requireRoles("ADMIN", "STORE_MANAGER"),
  (req, res, next) => controller.list(req, res, next));
router.get("/:shiftId/summary", authenticate, requireRoles("CASHIER", "STORE_MANAGER"),
  (req, res, next) => controller.summary(req, res, next));
router.post("/:shiftId/cash-movements", authenticate, requireRoles("CASHIER"),
  (req, res, next) => controller.addCashMovement(req, res, next));
router.post("/:shiftId/close", authenticate, requireRoles("CASHIER"),
  (req, res, next) => controller.close(req, res, next));
router.get("/:shiftId", authenticate, requireRoles("ADMIN", "STORE_MANAGER"),
  (req, res, next) => controller.getById(req, res, next));

export default router;
