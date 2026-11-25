import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { addDays, endOfDayVN, parseDateOnly, startOfDayVN, todayVN } from "../../utils/date";
import { describeBatch, summarizeBatches } from "./inventory.logic";
import type { BatchesQuery, ExpiryAlertsQuery, ListStockQuery, MovementsQuery } from "./inventory.schema";

const DEFAULT_WARNING_DAYS = 60; // DATABASE.md: EXPIRY_WARNING_DAYS = 60

/** Ngưỡng cận hạn N ngày lấy từ SYSTEM_SETTINGS; chưa cấu hình thì dùng 60. */
async function getWarningDays(): Promise<number> {
  const s = await prisma.systemSetting.findUnique({ where: { settingKey: "EXPIRY_WARNING_DAYS" } });
  const n = Number(s?.settingValue);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_WARNING_DAYS;
}

export class InventoryService {
  // ───────── UC-STK-02 bước 1–3: sản phẩm + tổng tồn ─────────
  async listStock(query: ListStockQuery) {
    const { page, pageSize } = query;
    const [today, warnDays] = [todayVN(), await getWarningDays()];

    const conds: Prisma.ProductWhereInput[] = [];
    if (query.keyword) {
      conds.push({
        OR: [
          { sku: { contains: query.keyword, mode: "insensitive" } },
          { productName: { contains: query.keyword, mode: "insensitive" } },
          { barcode: { contains: query.keyword } },
          { batches: { some: { lotCode: { contains: query.keyword, mode: "insensitive" } } } },
        ],
      });
    }
    if (query.hasStock === "true") conds.push({ batches: { some: { onHandQty: { gt: 0 } } } });
    if (query.hasStock === "false") conds.push({ batches: { none: { onHandQty: { gt: 0 } } } });
    if (query.lowStock === "true") {
      conds.push({
        batches: { some: { onHandQty: { gt: 0 } } },
      });
    }
    if (query.nearExpiry === "true") {
      const warnDays = (await getWarningDays());
      conds.push({
        batches: {
          some: {
            onHandQty: { gt: 0 },
            expDate: { gte: todayVN(), lte: addDays(todayVN(), warnDays) },
          },
        },
      });
    }
    const where: Prisma.ProductWhereInput = conds.length ? { AND: conds } : {};

    const [products, totalItems] = await Promise.all([
      prisma.product.findMany({
        where,
        select: {
          sku: true,
          productName: true,
          unit: true,
          batches: { select: { expDate: true, onHandQty: true, warehouseQuantity: true, blockedQty: true, lockedByCheckId: true } },
        },
        orderBy: { productName: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ]);

    const items = products.map(({ batches, ...p }) => ({ ...p, ...summarizeBatches(batches, today, warnDays) }));
    return { items, page, pageSize, totalItems, expiryWarningDays: warnDays };
  }

  // ───────── UC-STK-02 bước 4–5: các lô của một sản phẩm (hạn dùng gần nhất trước) ─────────
  async getProductBatches(sku: string, query: BatchesQuery) {
    const product = await prisma.product.findUnique({
      where: { sku },
      select: { id: true, sku: true, productName: true, unit: true },
    });
    if (!product) throw new AppError(404, "PROD_NOT_FOUND", "Không tìm thấy sản phẩm");

    const [today, warnDays] = [todayVN(), await getWarningDays()];
    const rows = await prisma.batch.findMany({
      where: { productId: product.id, ...(query.includeEmpty === "true" ? {} : { onHandQty: { gt: 0 } }) },
      orderBy: [{ expDate: "asc" }, { id: "asc" }],
    });

    return {
      product: { sku: product.sku, productName: product.productName, unit: product.unit },
      summary: summarizeBatches(rows, today, warnDays),
      batches: rows.map((b) => describeBatch(b, today, warnDays)),
      expiryWarningDays: warnDays,
    };
  }

  // ───────── UC-STK-02 bước 6: lịch sử nhập, xuất, điều chỉnh của một lô (thẻ kho) ─────────
  async getBatchMovements(batchId: number, query: MovementsQuery) {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: { product: { select: { sku: true, productName: true, unit: true } } },
    });
    if (!batch) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");

    const [today, warnDays] = [todayVN(), await getWarningDays()];
    const { page, pageSize } = query;
    const where: Prisma.StockMovementWhereInput = {
      batchId,
      ...(query.referenceType ? { referenceType: query.referenceType } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: startOfDayVN(query.from) } : {}),
              ...(query.to ? { lte: endOfDayVN(query.to) } : {}),
            },
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: { fullName: true } } },
      }),
      prisma.stockMovement.count({ where }),
    ]);

    // Chứng từ gốc: hiện tra được mã phiếu nhập; các loại khác bổ sung khi module tương ứng xong.
    const poIds = rows.filter((r) => r.referenceType === "PURCHASE").map((r) => Number(r.referenceId));
    const pos = poIds.length
      ? await prisma.purchaseOrder.findMany({ where: { id: { in: poIds } }, select: { id: true, poCode: true } })
      : [];
    const poCodeById = new Map(pos.map((p) => [p.id, p.poCode]));

    // id và referenceId là BigInt, JSON không tự serialize được → đổi sang number.
    const items = rows.map((r) => ({
      id: Number(r.id),
      referenceType: r.referenceType,
      referenceId: Number(r.referenceId),
      referenceCode: r.referenceType === "PURCHASE" ? (poCodeById.get(Number(r.referenceId)) ?? null) : null,
      quantityChange: r.quantityChange,
      balanceAfter: r.balanceAfter,
      reason: r.reason,
      createdAt: r.createdAt,
      createdBy: r.user?.fullName ?? null,
    }));

    return {
      batch: { ...describeBatch(batch, today, warnDays), sku: batch.product.sku, productName: batch.product.productName },
      items,
      page,
      pageSize,
      totalItems,
    };
  }

  // ───────── UC-STK-03: lô cận hạn / hết hạn còn tồn ─────────
  async getExpiryAlerts(query: ExpiryAlertsQuery) {
    const { page, pageSize } = query;
    const [today, warnDays] = [todayVN(), await getWarningDays()];
    const limit = addDays(today, warnDays);

    // Phạm vi hạn dùng theo trạng thái; không gửi status = hết hạn + cận hạn
    const statusRange: Prisma.DateTimeFilter =
      query.status === "EXPIRED"
        ? { lt: parseDateOnly(today) }
        : query.status === "NEAR_EXPIRY"
          ? { gte: parseDateOnly(today), lte: parseDateOnly(limit) }
          : { lte: parseDateOnly(limit) };

    const base: Prisma.BatchWhereInput = {
      onHandQty: { gt: 0 }, // chỉ lô còn tồn
      ...(query.sku ? { product: { sku: query.sku } } : {}),
    };

    const conds: Prisma.BatchWhereInput[] = [base, { expDate: statusRange }];
    if (query.expFrom) conds.push({ expDate: { gte: parseDateOnly(query.expFrom) } });
    if (query.expTo) conds.push({ expDate: { lte: parseDateOnly(query.expTo) } });
    const where: Prisma.BatchWhereInput = { AND: conds };

    const [rows, totalItems, expiredBatches, nearExpiryBatches] = await Promise.all([
      prisma.batch.findMany({
        where,
        orderBy: [{ expDate: "asc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { product: { select: { sku: true, productName: true, unit: true } } },
      }),
      prisma.batch.count({ where }),
      prisma.batch.count({ where: { AND: [base, { expDate: { lt: parseDateOnly(today) } }] } }),
      prisma.batch.count({
        where: { AND: [base, { expDate: { gte: parseDateOnly(today), lte: parseDateOnly(limit) } }] },
      }),
    ]);

    const items = rows.map((b) => {
      const d = describeBatch(b, today, warnDays);
      return {
        sku: b.product.sku,
        productName: b.product.productName,
        unit: b.product.unit,
        batchId: b.id,
        lotCode: b.lotCode,
        expDate: d.expDate,
        daysLeft: d.daysLeft,
        onHandQty: d.onHandQty,
        blockedQty: d.blockedQty,
        availableQty: d.availableQty,
        isLocked: d.isLocked,
        status: d.status,
      };
    });

    return {
      items,
      page,
      pageSize,
      totalItems,
      summary: { expiredBatches, nearExpiryBatches },
      expiryWarningDays: warnDays,
      today,
    };
  }
}
