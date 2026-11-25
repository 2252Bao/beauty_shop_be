import { Router } from "express";
import { authenticate, requirePermission, requireRoles } from "../auth/auth.middleware";
import { DisposalController } from "./disposal.controller";

const router = Router();
const controller = new DisposalController();

router.use(authenticate);

// UC-STK-06: Lập đề nghị xuất hủy - INVENTORY_STAFF
// UC-STK-07: Duyệt xuất hủy - STORE_MANAGER, ADMIN
const canCreate = requirePermission("INVENTORY_DISPOSAL");
const canApprove = requireRoles("STORE_MANAGER", "ADMIN");

router.post("/", canCreate, (req, res, next) => controller.create(req, res, next));
router.get("/", canCreate, (req, res, next) => controller.list(req, res, next));
router.get("/:disposalCode", canCreate, (req, res, next) => controller.detail(req, res, next));
router.get("/:disposalCode/export", canCreate, (req, res, next) => controller.export(req, res, next));
router.post("/:disposalCode/approve", canApprove, (req, res, next) => controller.approve(req, res, next));

export default router;
