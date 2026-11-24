import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { AuditLogController } from "./audit-log.controller";

const router = Router();
const controller = new AuditLogController();

router.use(authenticate);
router.use(requirePermission("AUDIT_VIEW")); // báo cáo tiến độ: ADMIN xem nhật ký thao tác. Chỉ đọc, không có API sửa/xóa.

router.get("/", (req, res, next) => controller.getList(req, res, next));
router.get("/filters", (req, res, next) => controller.getFilters(req, res, next)); // đặt TRƯỚC "/:logId"
router.get("/:logId", (req, res, next) => controller.getDetail(req, res, next));

export default router;
