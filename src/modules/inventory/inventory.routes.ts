import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { InventoryController } from "./inventory.controller";

const router = Router();
const controller = new InventoryController();

router.use(authenticate);
router.use(requirePermission("INVENTORY_VIEW")); // UC-STK-02, 03: chỉ xem, không sửa dữ liệu

router.get("/products", (req, res, next) => controller.getStock(req, res, next));
router.get("/products/:sku/batches", (req, res, next) => controller.getProductBatches(req, res, next));
router.get("/batches/:batchId/movements", (req, res, next) => controller.getBatchMovements(req, res, next));
router.get("/expiry-alerts", (req, res, next) => controller.getExpiryAlerts(req, res, next));

export default router;
