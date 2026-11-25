import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { PurchaseOrderController } from "./purchase-order.controller";

const router = Router();
const controller = new PurchaseOrderController();

router.use(authenticate);

// Contract UC-STK-01: INVENTORY_STAFF. Xem phiếu dùng INVENTORY_VIEW.
const canView = requirePermission("INVENTORY_VIEW");
const canImport = requirePermission("INVENTORY_IMPORT");

router.post("/", canImport, (req, res, next) => controller.create(req, res, next));
router.get("/export", canView, (req, res, next) => controller.export(req, res, next));
router.get("/", canView, (req, res, next) => controller.getList(req, res, next));
router.get("/:poCode", canView, (req, res, next) => controller.getDetail(req, res, next));
router.put("/:poCode", canImport, (req, res, next) => controller.update(req, res, next));
router.patch("/:poCode/cancel", canImport, (req, res, next) => controller.cancel(req, res, next));

export default router;
