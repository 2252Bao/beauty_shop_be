import prisma from "../../config/prisma";
import { addDays, parseDateOnly, todayVN } from "../../utils/date";
import { describeBatch, expiryStatusOf, summarizeBatches } from "../inventory/inventory.logic";
import type { InventoryReportQuery } from "./inventory-report.schema";

const DEFAULT_WARNING_DAYS = 60; // DATABASE.md: EXPIRY_WARNING_DAYS = 60

async function getWarningDays(): Promise<number> {
  const s = await prisma.systemSetting.findUnique({ where: { settingKey: "EXPIRY_WARNING_DAYS" } });
  const n = Number(s?.settingValue);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_WARNING_DAYS;
}

export class InventoryReportService {
  /**
   * UC-REP-03.
   * belowMinStock: sản phẩm đang kinh doanh và cho phép bán mà SỐ BÁN ĐƯỢC (availableQty) thấp hơn ngưỡng
   *   minStockAlert. availableQty chỉ tính lô còn hạn, không bị khóa kiểm kho, đã trừ phần bị chặn.
   *   Sản phẩm hết sạch hoặc chưa nhập lần nào (availableQty = 0) cũng được liệt kê.
   * expiryBatches: lô còn tồn đã hết hạn hoặc sẽ hết hạn trong vòng `nearExpiryDays` ngày tới.
   */
  async getInventoryReport(query: InventoryReportQuery) {
    const today = todayVN();
    const nearExpiryDays = query.nearExpiryDays ?? (await getWarningDays());
    const limit = addDays(today, nearExpiryDays);

    const [products, batches] = await Promise.all([
      prisma.product.findMany({
        where: { status: "ACTIVE", isSellable: true },
        select: {
          sku: true,
          productName: true,
          minStockAlert: true,
          batches: { select: { expDate: true, onHandQty: true, blockedQty: true, lockedByCheckId: true } },
        },
      }),
      prisma.batch.findMany({
        where: { onHandQty: { gt: 0 }, expDate: { lte: parseDateOnly(limit) } },
        orderBy: [{ expDate: "asc" }, { id: "asc" }],
        include: { product: { select: { sku: true, productName: true } } },
      }),
    ]);

    const belowMinStock = products
      .map((p) => ({
        sku: p.sku,
        productName: p.productName,
        availableQty: summarizeBatches(p.batches, today, nearExpiryDays).availableQty,
        minStockAlert: p.minStockAlert,
      }))
      .filter((p) => p.availableQty < p.minStockAlert)
      .sort((a, b) => a.availableQty - b.availableQty || a.sku.localeCompare(b.sku));

    const expiryBatches = batches.map((b) => {
      const d = describeBatch(b, today, nearExpiryDays);
      return {
        sku: b.product.sku,
        productName: b.product.productName,
        lotCode: b.lotCode,
        expDate: d.expDate,
        daysLeft: d.daysLeft,
        onHandQty: b.onHandQty,
        status: expiryStatusOf(d.expDate, today, nearExpiryDays), // EXPIRED | NEAR_EXPIRY (không bao giờ VALID vì đã lọc ≤ hạn cảnh báo)
      };
    });

    return {
      belowMinStock,
      expiryBatches,
      nearExpiryDays,
      generatedAt: new Date(),
      summary: {
        belowMinStockCount: belowMinStock.length,
        expiredBatches: expiryBatches.filter((b) => b.status === "EXPIRED").length,
        nearExpiryBatches: expiryBatches.filter((b) => b.status === "NEAR_EXPIRY").length,
      },
    };
  }
}
