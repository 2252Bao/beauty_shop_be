import { Router } from "express";
import { authenticate, requireRoles } from "../auth/auth.middleware";
import { OrderController } from "./order.controller";
import { RevenueReportController } from "../reports/revenue-report.controller";

const router = Router();
const controller = new OrderController();
const revenueReport = new RevenueReportController();
const cashierOnly = [authenticate, requireRoles("CASHIER")];
router.get("/", authenticate, requireRoles("ADMIN", "STORE_MANAGER"),
  (req, res, next) => revenueReport.orderHistory(req, res, next));
router.get("/export", authenticate, requireRoles("ADMIN", "STORE_MANAGER"),
  (req, res, next) => revenueReport.exportOrderHistory(req, res, next));

router.post("/calculate", ...cashierOnly, (req, res, next) => controller.calculate(req, res, next));
router.get("/drafts", ...cashierOnly, (req, res, next) => controller.listDrafts(req, res, next));
router.post("/exchange", ...cashierOnly, (req, res, next) => controller.exchange(req, res, next));
router.get("/:orderCode/returnable-items", ...cashierOnly,
  (req, res, next) => controller.returnableItems(req, res, next));
router.post("/:orderCode/voucher", ...cashierOnly, (req, res, next) =>
  controller.applyVoucher(req, res, next));
router.delete("/:orderCode/voucher", ...cashierOnly, (req, res, next) =>
  controller.removeVoucher(req, res, next));
router.patch("/:orderCode/cancel", ...cashierOnly, (req, res, next) =>
  controller.cancel(req, res, next));
router.post("/:orderCode/payment", ...cashierOnly, (req, res, next) => controller.pay(req, res, next));
router.post("/", ...cashierOnly, (req, res, next) => controller.create(req, res, next));
router.get("/:orderCode", authenticate, requireRoles("ADMIN", "STORE_MANAGER"),
  (req, res, next) => revenueReport.orderDetail(req, res, next));

export default router;
