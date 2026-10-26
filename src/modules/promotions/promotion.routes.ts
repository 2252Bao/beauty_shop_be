import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { PromotionController } from "./promotion.controller";

const router = Router();
const controller = new PromotionController();

router.use(authenticate);
router.get("/", requireRoles("ADMIN", "STORE_MANAGER", "CASHIER"), (req, res, next) =>
  controller.list(req, res, next),
);
router.post("/", requireRoles("ADMIN", "STORE_MANAGER"), (req, res, next) =>
  controller.create(req, res, next),
);
router.put("/:voucherCode", requireRoles("ADMIN", "STORE_MANAGER"), (req, res, next) =>
  controller.update(req, res, next),
);
router.patch("/:voucherCode/pause", requireRoles("ADMIN", "STORE_MANAGER"), (req, res, next) =>
  controller.toggle(req, res, next),
);
router.get("/:voucherCode/report", requireRoles("ADMIN", "STORE_MANAGER"), (req, res, next) =>
  controller.report(req, res, next),
);

export default router;
