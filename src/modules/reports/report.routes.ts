import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { InventoryReportController } from "./inventory-report.controller";

const router = Router();
const inventoryReport = new InventoryReportController();

router.use(authenticate);

// Contract: mọi báo cáo (UC-REP-01..10) chỉ ADMIN. Quyền REPORT_VIEW chỉ cấp cho ADMIN.
// Các báo cáo khác (revenue, sales, purchases, products, customers, dashboard) do người phụ trách thêm vào router này.
router.get("/inventory", requirePermission("REPORT_VIEW"), (req, res, next) => inventoryReport.getInventoryReport(req, res, next));

export default router;
