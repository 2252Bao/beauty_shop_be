import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { SupplierController } from "./supplier.controller";

const router = Router();
const controller = new SupplierController();

router.use(authenticate);

// Nhân viên kho cần xem danh sách NCC khi lập phiếu nhập, nên INVENTORY_IMPORT cũng được xem.
const canView = requirePermission("SUPPLIER_VIEW");
const canManage = requirePermission("SUPPLIER_MANAGE");

router.get("/", canView, (req, res, next) => controller.getList(req, res, next));
router.get("/:id", canView, (req, res, next) => controller.getDetail(req, res, next));
router.get("/:id/products", canView, (req, res, next) => controller.getProducts(req, res, next));
router.post("/", canManage, (req, res, next) => controller.create(req, res, next));
router.patch("/:id", canManage, (req, res, next) => controller.update(req, res, next));
router.post("/:id/deactivate", canManage, (req, res, next) => controller.deactivate(req, res, next));

export default router;
