import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { PromotionController } from "./promotion.controller";

const router = Router();
const controller = new PromotionController();

router.use(authenticate);

router.get("/", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.list(req, res, next));
router.post("/", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.create(req, res, next));
router.get("/:voucherCode", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.detail(req, res, next));
router.put("/:voucherCode", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.update(req, res, next));
router.patch("/:voucherCode/pause", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.pause(req, res, next));
router.patch("/:voucherCode/resume", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.resume(req, res, next));
router.patch("/:voucherCode/cancel", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.cancel(req, res, next));
router.get("/:voucherCode/report", requirePermission("PROMOTION_MANAGE"), (req, res, next) => controller.report(req, res, next));

export default router;
