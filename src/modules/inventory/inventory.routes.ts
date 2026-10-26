import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { InventoryController } from "./inventory.controller";

const router = Router();
const controller = new InventoryController();

router.use(authenticate);
router.use(requirePermission("INVENTORY_VIEW")); // UC05, UC06: chỉ xem, không sửa dữ liệu

router.get("/products", (req, res, next) => controller.getStock(req, res, next));
router.get("/products/:productId/batches", (req, res, next) => controller.getProductBatches(req, res, next));
router.get("/batches/:batchId/movements", (req, res, next) => controller.getBatchMovements(req, res, next));
router.get("/expiry", (req, res, next) => controller.getExpiry(req, res, next));

export default router;
