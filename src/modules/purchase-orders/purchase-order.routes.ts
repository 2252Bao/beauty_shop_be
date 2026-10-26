import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { PurchaseOrderController } from "./purchase-order.controller";

const router = Router();
const controller = new PurchaseOrderController();

router.use(authenticate);

const canView = requirePermission("INVENTORY_VIEW");
const canImport = requirePermission("INVENTORY_IMPORT");

router.get("/", canView, (req, res, next) => controller.getList(req, res, next));
router.get("/:id", canView, (req, res, next) => controller.getDetail(req, res, next));
router.post("/", canImport, (req, res, next) => controller.createDraft(req, res, next));
router.put("/:id", canImport, (req, res, next) => controller.updateDraft(req, res, next));
router.post("/:id/confirm", canImport, (req, res, next) => controller.confirm(req, res, next));
router.post("/:id/cancel", canImport, (req, res, next) => controller.cancel(req, res, next));

export default router;
