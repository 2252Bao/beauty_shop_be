import prisma from "../config/prisma";
import { HttpError, notFound, ok } from "../core/http";
import type { Route } from "../core/router";
import { dayVN, isoVN } from "../core/time";
import { buildCustomerReport } from "../domain/reports/customers";
import { buildDashboard } from "../domain/reports/dashboard";
import { addDaysTo, previousRange, validateRange } from "../domain/reports/period";
import { buildPromotionEffect } from "../domain/reports/promotion-effect";
import { buildPurchaseReport } from "../domain/reports/purchase";
import { buildRevenueSeries, computeRevenueFigures, withoutProfit } from "../domain/reports/revenue";
import { buildSalesReport } from "../domain/reports/sales";
import { buildStockReport } from "../domain/reports/stock";
import type { CustomerItem, ProductItem } from "../types/api";
import type { DisposalDetail, InventoryCheckDetail } from "../types/inventory";
import type { CashierShift, OrderRecord, ReturnOrderRecord } from "../types/pos";
import type { ReportGranularity, ReportRange, RevenueReport } from "../types/reports";
import type { Batch, PurchaseOrderDetail } from "../types/stock";
import { productInclude, toProductItem } from "./catalog";
import { toCustomerBase } from "./customers";
import { checkInclude, toCheck } from "./inventory-checks";
import { disposalInclude, toDisposal } from "./disposals";
import { loadPromotions } from "./promo-lib";
import { orderInclude as poInclude, toDetail as toPurchaseDetail } from "./purchase-orders";
import { orderInclude, returnInclude, shiftInclude, toOrderRecord, toReturnRecord, toShift } from "./sales-lib";
import { toBatch } from "./stock-lib";

/** `fromDate`/`toDate` (mặc định 30 ngày gần nhất), kiểm `fromDate ≤ toDate`. */
function rangeFromQuery(query: URLSearchParams, now: Date): ReportRange {
  const today = dayVN(now);
  const range: ReportRange = { fromDate: query.get("fromDate") || addDaysTo(today, -29), toDate: query.get("toDate") || today };
  const error = validateRange(range);
  if (error) throw new HttpError(422, "REP_INVALID_RANGE", error);
  return range;
}

function granularityFromQuery(query: URLSearchParams): ReportGranularity {
  const v = query.get("granularity");
  return v === "WEEK" || v === "MONTH" ? v : "DAY";
}

// Dữ liệu nguồn cho các hàm `domain/reports` (cùng hình dạng bản ghi FE).
// Doanh thu, chi tiêu khách và hiệu quả khuyến mãi tính TRƯỚC làm tròn tiền mặt: bỏ phần làm tròn khỏi số tiền đơn/phiếu trả
// ngay khi nạp, để mọi báo cáo dùng chung một quy tắc (tiền mặt thực thu chỉ dùng ở chốt ca).
const loadOrders = async () => (await prisma.order.findMany({ where: { status: { not: "CANCELLED" } }, include: orderInclude }))
  .map(toOrderRecord)
  .map((o) => ({ ...o, totalAmount: o.totalAmount - o.roundingAdjustment })) as unknown as OrderRecord[];
const loadReturns = async () => (await prisma.returnOrder.findMany({ include: returnInclude }))
  .map(toReturnRecord)
  .map((r) => ({ ...r, totalRefundAmount: r.totalRefundAmount - r.roundingAdjustment })) as unknown as ReturnOrderRecord[];
const loadShifts = async () => (await prisma.cashierShift.findMany({ include: shiftInclude })).map(toShift) as unknown as CashierShift[];
const loadBatches = async () => (await prisma.batch.findMany()).map(toBatch) as unknown as Batch[];
const loadProductItems = async () => (await prisma.product.findMany({ include: productInclude })).map(toProductItem) as unknown as ProductItem[];
const loadChecks = async () => (await prisma.inventoryCheck.findMany({ include: checkInclude })).map(toCheck) as unknown as InventoryCheckDetail[];
const loadDisposals = async () => (await prisma.disposalRequest.findMany({ include: disposalInclude })).map(toDisposal) as unknown as DisposalDetail[];
const loadPurchaseOrders = async () => {
  const rows = await prisma.purchaseOrder.findMany({ where: { status: { not: "DRAFT" } }, include: poInclude });
  return (await Promise.all(rows.map(toPurchaseDetail))) as unknown as PurchaseOrderDetail[];
};
const loadCustomers = async () => (await prisma.customer.findMany({ include: { tier: true } })).map(toCustomerBase) as unknown as CustomerItem[];

export const reportRoutes: Route[] = [
  {
    method: "GET",
    path: "/reports/revenue",
    permission: "REPORT_REVENUE",
    handler: async ({ query, now, permissions }) => {
      const range = rangeFromQuery(query, now);
      const granularity = granularityFromQuery(query);
      const src = { orders: await loadOrders(), returns: await loadReturns() };
      const showProfit = permissions.includes("REPORT_PROFIT");
      const view = <T extends ReturnType<typeof computeRevenueFigures>>(f: T): T => (showProfit ? f : withoutProfit(f));
      const prev = query.get("compare") === "true" ? previousRange(range) : null;
      const data: RevenueReport = {
        range,
        granularity,
        showProfit,
        totals: view(computeRevenueFigures(src, range)),
        previousRange: prev,
        previous: prev ? view(computeRevenueFigures(src, prev)) : null,
        series: buildRevenueSeries(src, range, granularity).map(view),
      };
      return ok(data);
    },
  },
  {
    method: "GET",
    path: "/reports/sales",
    permission: ["REPORT_SALES", "REPORT_SALES_OWN_SHIFT"],
    handler: async ({ query, now, permissions, user }) => {
      const range = rangeFromQuery(query, now);
      const sellable = await prisma.product.findMany({ where: { status: "ACTIVE", isSellable: true }, select: { id: true, sku: true, productName: true } });
      return ok(buildSalesReport(
        { orders: await loadOrders(), returns: await loadReturns(), shifts: await loadShifts(), products: sellable },
        range,
        { onlyCashierId: permissions.includes("REPORT_SALES") ? undefined : user.id },
      ));
    },
  },
  {
    method: "GET",
    path: "/reports/stock",
    permission: "REPORT_STOCK",
    handler: async ({ query, now }) => ok(buildStockReport(
      { batches: await loadBatches(), products: await loadProductItems(), disposals: await loadDisposals() },
      rangeFromQuery(query, now),
      dayVN(now),
    )),
  },
  {
    method: "GET",
    path: "/reports/purchases",
    permission: "REPORT_PURCHASE",
    handler: async ({ query, now }) => ok(buildPurchaseReport(
      { orders: await loadPurchaseOrders(), products: await loadProductItems() },
      rangeFromQuery(query, now),
      granularityFromQuery(query),
    )),
  },
  {
    method: "GET",
    path: "/reports/customers",
    permission: "REPORT_CUSTOMER",
    handler: async ({ query, now }) => ok(buildCustomerReport(
      { customers: await loadCustomers(), orders: await loadOrders(), returns: await loadReturns() },
      rangeFromQuery(query, now),
      granularityFromQuery(query),
    )),
  },
  {
    method: "GET",
    path: "/reports/dashboard",
    permission: ["REPORT_DASHBOARD", "REPORT_DASHBOARD_STOCK"],
    handler: async ({ now, permissions }) => ok(buildDashboard(
      {
        orders: await loadOrders(),
        returns: await loadReturns(),
        shifts: await loadShifts(),
        batches: await loadBatches(),
        products: await loadProductItems(),
        inventoryChecks: await loadChecks(),
        disposals: await loadDisposals(),
      },
      dayVN(now),
      isoVN(now),
      permissions.includes("REPORT_DASHBOARD"),
    )),
  },
  {
    method: "GET",
    path: "/promotions/:id/effect",
    permission: "PROMOTION_REPORT",
    handler: async ({ params, query, now }) => {
      const [promotion] = await loadPromotions(prisma, { id: /^\d+$/.test(params.id) ? Number(params.id) : -1 });
      if (!promotion) throw notFound("PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
      return ok(buildPromotionEffect(await loadOrders(), promotion, rangeFromQuery(query, now)));
    },
  },
];
