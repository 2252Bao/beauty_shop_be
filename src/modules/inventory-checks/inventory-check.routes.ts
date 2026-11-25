import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { InventoryCheckController } from "./inventory-check.controller";
import { DisplayStockController } from "./display-stock.controller";

const router = Router();
const controller = new InventoryCheckController();
const displayStockController = new DisplayStockController();

router.use(authenticate);

// UC-STK-04: Lập phiếu kiểm kho - INVENTORY_STAFF
// UC-STK-05: Duyệt điều chỉnh - STORE_MANAGER
const canCreate = requirePermission("INVENTORY_IMPORT");
const canApprove = requirePermission("INVENTORY_APPROVE");

router.post("/", canCreate, (req, res, next) => controller.create(req, res, next));
router.get("/", canCreate, (req, res, next) => controller.list(req, res, next));
router.post("/:checkCode/count", canCreate, (req, res, next) => controller.submitCount(req, res, next));
router.post("/:checkCode/complete", canCreate, (req, res, next) => controller.complete(req, res, next));
router.post("/:checkCode/approve", canApprove, (req, res, next) => controller.approve(req, res, next));
router.get("/:checkCode/export", canCreate, (req, res, next) => controller.export(req, res, next));
router.get("/:checkCode", canCreate, (req, res, next) => controller.detail(req, res, next));
router.get("/display-stock", canCreate, (req, res, next) => displayStockController.list(req, res, next));
router.put("/display-stock/:batchId", canCreate, (req, res, next) => displayStockController.update(req, res, next));

export default router;
