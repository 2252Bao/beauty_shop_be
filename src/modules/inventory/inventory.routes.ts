import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { InventoryController } from "./inventory.controller";
import { InventoryTransferController } from "./inventory-transfer.controller";

const router = Router();
const controller = new InventoryController();
const transferController = new InventoryTransferController();

router.use(authenticate);
router.use(requirePermission("INVENTORY_VIEW")); // UC-STK-02, 03: chỉ xem, không sửa dữ liệu

router.get("/products", (req, res, next) => controller.getStock(req, res, next));
router.get("/products/:sku/batches", (req, res, next) => controller.getProductBatches(req, res, next));
router.get("/batches/:batchId/movements", (req, res, next) => controller.getBatchMovements(req, res, next));
router.get("/expiry-alerts", (req, res, next) => controller.getExpiryAlerts(req, res, next));
router.get("/transfers/suggest", requirePermission("INVENTORY_VIEW"), (req, res, next) => transferController.suggest(req, res, next));
router.get("/transfers", requirePermission("INVENTORY_VIEW"), (req, res, next) => transferController.list(req, res, next));
router.get("/transfers/:transferCode", requirePermission("INVENTORY_VIEW"), (req, res, next) => transferController.detail(req, res, next));
router.post("/transfers", requirePermission("INVENTORY_IMPORT"), (req, res, next) => transferController.create(req, res, next));

export default router;
