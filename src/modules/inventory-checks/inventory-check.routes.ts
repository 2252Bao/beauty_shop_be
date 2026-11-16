import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { InventoryCheckController } from "./inventory-check.controller";

const router = Router();
const controller = new InventoryCheckController();

router.use(authenticate);

// UC-STK-04: Lập phiếu kiểm kho - INVENTORY_STAFF
// UC-STK-05: Duyệt điều chỉnh - STORE_MANAGER
const canCreate = requirePermission("INVENTORY_IMPORT");
const canApprove = requirePermission("INVENTORY_APPROVE");

router.post("/", canCreate, (req, res, next) => controller.create(req, res, next));
router.post("/:checkCode/approve", canApprove, (req, res, next) => controller.approve(req, res, next));

export default router;
