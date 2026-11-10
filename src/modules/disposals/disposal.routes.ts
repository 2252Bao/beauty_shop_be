import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { DisposalController } from "./disposal.controller";

const router = Router();
const controller = new DisposalController();

router.use(authenticate);

// UC-STK-06: Lập đề nghị xuất hủy - INVENTORY_STAFF
// UC-STK-07: Duyệt xuất hủy - STORE_MANAGER, ADMIN
const canCreate = requirePermission("INVENTORY_IMPORT");
const canApprove = requirePermission("INVENTORY_APPROVE");

router.post("/", canCreate, (req, res, next) => controller.create(req, res, next));
router.post("/:disposalCode/approve", canApprove, (req, res, next) => controller.approve(req, res, next));

export default router;
