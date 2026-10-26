import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { ShiftController } from "./shift.controller";

const router = Router();
const controller = new ShiftController();

router.use(authenticate, requireRoles("CASHIER"));
router.get("/current", (req, res, next) => controller.getCurrent(req, res, next));
router.post("/open", (req, res, next) => controller.open(req, res, next));

export default router;
