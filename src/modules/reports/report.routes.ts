import { Router } from "express";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../auth/auth.middleware";
import { InventoryReportController } from "./inventory-report.controller";
import { RevenueReportController } from "./revenue-report.controller";
import { ContractReportController } from "./contract-report.controller";

const router = Router();
const inventoryReport = new InventoryReportController();
const revenueReport = new RevenueReportController();
const contractReport = new ContractReportController();

router.use(authenticate);

// Contract: mọi báo cáo (UC-REP-01..10) chỉ ADMIN. Quyền REPORT_VIEW chỉ cấp cho ADMIN.
// Các báo cáo khác (revenue, sales, purchases, products, customers, dashboard) do người phụ trách thêm vào router này.
router.get("/inventory", requirePermission("REPORT_VIEW"), (req, res, next) => inventoryReport.getInventoryReport(req, res, next));
router.get("/executive-dashboard", requirePermission("REPORT_VIEW"), (req, res, next) => revenueReport.executiveDashboard(req, res, next));
router.get("/executive-dashboard/export", requirePermission("REPORT_VIEW"), (req, res, next) => revenueReport.exportExecutiveDashboard(req, res, next));
router.get("/revenue", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.revenue(req, res, next));
router.get("/sales", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.sales(req, res, next));
router.get("/purchases", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.purchases(req, res, next));
router.get("/products", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.products(req, res, next));
router.get("/customers", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.customers(req, res, next));
router.get("/dashboard", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.dashboard(req, res, next));
router.get("/:reportType/comparison", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.comparison(req, res, next));
router.get("/:reportType/export", requirePermission("REPORT_VIEW"), (req, res, next) => contractReport.exportReport(req, res, next));

export default router;
