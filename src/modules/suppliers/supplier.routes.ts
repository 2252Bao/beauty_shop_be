import { Router } from "express";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { SupplierController } from "./supplier.controller";

const router = Router();
const controller = new SupplierController();

router.use(authenticate);

// Contract: xem = ADMIN + INVENTORY_STAFF (SUPPLIER_VIEW); thêm/sửa/ngừng/khôi phục = chỉ ADMIN (SUPPLIER_MANAGE)
const canView = requirePermission("SUPPLIER_VIEW");
const canManage = requirePermission("SUPPLIER_MANAGE");

router.get("/", canView, (req, res, next) => controller.getList(req, res, next));
router.post("/", canManage, (req, res, next) => controller.create(req, res, next));
router.get("/:supplierCode", canView, (req, res, next) => controller.getDetail(req, res, next));
router.put("/:supplierCode", canManage, (req, res, next) => controller.update(req, res, next));
router.patch("/:supplierCode/deactivate", canManage, (req, res, next) => controller.deactivate(req, res, next));
router.patch("/:supplierCode/restore", canManage, (req, res, next) => controller.restore(req, res, next));
router.get("/:supplierCode/purchase-orders", canView, (req, res, next) => controller.getPurchaseOrders(req, res, next));
router.get("/:supplierCode/products", canView, (req, res, next) => controller.getProducts(req, res, next));

export default router;
