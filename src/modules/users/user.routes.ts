import { Router } from "express";
import { authenticate, requireAdmin } from "../auth/auth.middleware";
import { UserController } from "./user.controller";
import { RevenueReportController } from "../reports/revenue-report.controller";

const router = Router();
const controller = new UserController();
const revenueReport = new RevenueReportController();

router.get("/me", authenticate, (req, res, next) => controller.getMe(req, res, next));
router.get("/:employeeCode/sales-performance", authenticate, requireAdmin,
  (req, res, next) => revenueReport.employeePerformance(req, res, next));
router.get("/", authenticate, requireAdmin, (req, res, next) => controller.getList(req, res, next));
router.post("/", authenticate, requireAdmin, (req, res, next) => controller.create(req, res, next));
router.patch("/:username/roles", authenticate, requireAdmin, (req, res, next) =>
  controller.updateRoles(req, res, next),
);
router.patch("/:username/unlock", authenticate, requireAdmin, (req, res, next) =>
  controller.unlock(req, res, next),
);

export default router;
