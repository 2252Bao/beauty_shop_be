import prisma from "../config/prisma";
import { HttpError, keywordOf, filterOf, notFound, num, ok, paginate } from "../core/http";
import type { Route } from "../core/router";
import { dateOnly, dayVN, isoVN } from "../core/time";
import { hasPermission } from "../domain/permissions";
import { compareFefo, daysUntilExpiry, expiryStatusForProduct } from "../domain/stock/batch";
import { expiryFieldsOf } from "./catalog";
import { activeCheckIds, findBatchById, locationSellableQty, referenceCodeOf, referenceCodes, toBatch } from "./stock-lib";

/** Có STOCK_VIEW hoặc STOCK_EXPIRY_VIEW thì thấy đủ tồn, cách ly, giá vốn; chỉ có STOCK_VIEW_AVAILABLE thì chỉ thấy tồn khả dụng. */
const FULL_VIEW = ["STOCK_VIEW", "STOCK_EXPIRY_VIEW"] as const;

export type StockBatchItem = Awaited<ReturnType<typeof buildItems>>[number];

/** `StockBatchItem[]` cho mọi lô (hoặc các lô của `productIds`). */
export async function buildItems(now: Date, full: boolean, productIds?: number[]) {
  const today = dayVN(now);
  const [rows, active] = await Promise.all([
    prisma.batch.findMany({
      where: productIds ? { productId: { in: productIds } } : {},
      include: { product: { include: { brand: true, category: true } } },
    }),
    activeCheckIds(),
  ]);
  const batches = rows.map((r) => ({ ...toBatch(r), product: r.product }));
  const rank = new Map<number, number>();
  const counter = new Map<number, number>();
  batches
    .filter((b) => locationSellableQty(b, today) > 0 && b.product.isSellable !== false)
    .sort(compareFefo)
    .forEach((b) => {
      const n = (counter.get(b.productId) ?? 0) + 1;
      counter.set(b.productId, n);
      rank.set(b.id, n);
    });
  return batches.map((b) => {
    const p = b.product;
    const item = {
      id: b.id,
      productId: b.productId,
      sku: p.sku,
      productName: p.productName,
      barcode: p.barcode ?? null,
      brandName: p.brand.brandName,
      categoryName: p.category.categoryName,
      categoryCode: p.category.categoryCode,
      unit: p.unit,
      isSellable: p.isSellable,
      lotCode: b.lotCode,
      mfgDate: b.mfgDate ?? null,
      expDate: b.expDate,
      daysToExpiry: daysUntilExpiry(b.expDate, today),
      expiryStatus: expiryStatusForProduct(b.expDate, today, expiryFieldsOf(p)),
      availableQty: p.isSellable ? locationSellableQty(b, today) : 0,
      warehouseQty: b.warehouseQty,
      displayQty: b.onHandQty - b.warehouseQty,
      fefoRank: rank.get(b.id) ?? null,
      retailPrice: num(p.retailPrice),
    } as Record<string, unknown> & {
      id: number; productId: number; sku: string; productName: string; barcode: string | null; lotCode: string; expDate: string;
      expiryStatus: string; availableQty: number; categoryCode: string; onHandQty?: number; blockedQty?: number; costPrice?: number;
    };
    if (full) {
      item.onHandQty = b.onHandQty;
      item.blockedQty = b.blockedQty;
      item.costPrice = b.costPrice;
      // Chỉ báo khóa khi phiếu kiểm kê còn đang chạy (khớp mock FE).
      item.lockedByCheckId = b.lockedByCheckId && active.has(b.lockedByCheckId) ? b.lockedByCheckId : null;
      item.displayLockedByCheckId = b.displayLockedByCheckId && active.has(b.displayLockedByCheckId) ? b.displayLockedByCheckId : null;
      item.createdAt = b.createdAt;
    }
    return item;
  });
}

/** Bỏ trường nội bộ trước khi trả cho FE. */
const clean = <T extends { categoryCode?: string; retailPrice?: number }>(i: T) => {
  const { categoryCode: _c, retailPrice: _r, ...rest } = i;
  return rest;
};

export const stockRoutes: Route[] = [
  {
    method: "GET",
    path: "/stock/batches",
    permission: ["STOCK_VIEW", "STOCK_VIEW_AVAILABLE", "STOCK_EXPIRY_VIEW"],
    handler: async ({ query, now, permissions }) => {
      const full = hasPermission(permissions, [...FULL_VIEW]);
      const kw = keywordOf(query);
      const expiry = query.get("expiry") ?? "ALL";
      const categoryCode = filterOf(query, "categoryCode");
      const productId = Number(query.get("productId")) || null;
      let items = await buildItems(now, full, productId ? [productId] : undefined);
      if (!full) items = items.filter((i) => i.availableQty > 0); // thu ngân: chỉ lô bán được
      items = items.filter((i) => {
        if (kw && ![i.sku, i.productName, i.lotCode, i.barcode ?? ""].some((v) => v.toLowerCase().includes(kw))) return false;
        if (categoryCode && i.categoryCode !== categoryCode) return false;
        if (full) {
          if (expiry === "WARNING" && i.expiryStatus === "OK") return false;
          if ((expiry === "NEAR_EXPIRY" || expiry === "EXPIRED" || expiry === "OK") && i.expiryStatus !== expiry) return false;
          if (query.get("quarantined") === "true" && !(i.blockedQty && i.blockedQty > 0)) return false;
          if (query.get("inStockOnly") === "true" && !(i.onHandQty && i.onHandQty > 0)) return false;
        }
        return true;
      });
      items.sort((a, b) => compareFefo(a, b));
      return ok(paginate(items.map(clean), query), "Lấy tồn kho theo lô thành công");
    },
  },
  {
    method: "GET",
    path: "/stock/summary",
    permission: [...FULL_VIEW],
    handler: async ({ now }) => {
      const items = (await buildItems(now, true)).filter((i) => (i.onHandQty ?? 0) > 0);
      return ok({
        skuCount: new Set(items.map((i) => i.productId)).size,
        lotCount: items.length,
        nearExpiryLots: items.filter((i) => i.expiryStatus === "NEAR_EXPIRY").length,
        expiredLots: items.filter((i) => i.expiryStatus === "EXPIRED").length,
        quarantinedUnits: items.reduce((n, i) => n + (i.blockedQty ?? 0), 0),
        quarantinedValue: items.reduce((n, i) => n + (i.blockedQty ?? 0) * (i.costPrice ?? 0), 0),
      }, "Lấy tổng quan tồn kho thành công");
    },
  },
  {
    method: "GET",
    path: "/stock/fefo",
    permission: ["STOCK_VIEW", "STOCK_VIEW_AVAILABLE"],
    handler: async ({ query, now, permissions }) => {
      const code = (query.get("code") ?? "").trim();
      if (!code) throw new HttpError(400, "COMMON_VALIDATION_FAILED", "Vui lòng nhập mã vạch hoặc SKU");
      const product = await prisma.product.findFirst({
        where: { OR: [{ barcode: { equals: code, mode: "insensitive" } }, { sku: { equals: code, mode: "insensitive" } }] },
      });
      if (!product) throw notFound("PROD_NOT_FOUND", "Không tìm thấy sản phẩm với mã vừa quét");
      const full = hasPermission(permissions, [...FULL_VIEW]);
      const batches = (await buildItems(now, full, [product.id])).filter((i) => i.availableQty > 0).sort(compareFefo).map(clean);
      return ok({ productId: product.id, sku: product.sku, productName: product.productName, barcode: product.barcode ?? null, batches },
        "Tra cứu lô theo FEFO thành công");
    },
  },
  {
    method: "GET",
    path: "/stock/batches/:id",
    permission: [...FULL_VIEW],
    handler: async ({ params, now }) => {
      const batch = await findBatchById(prisma, Number(params.id) || -1);
      const item = (await buildItems(now, true, [batch.productId])).find((i) => i.id === batch.id)!;
      const [poLine, movements, pending] = await Promise.all([
        prisma.purchaseOrderDetail.findFirst({ where: { batchId: batch.id, po: { status: "COMPLETED" } }, include: { po: { include: { supplier: true } } } }),
        prisma.stockMovement.findMany({
          where: { batchId: batch.id },
          include: { user: { select: { fullName: true } } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        }),
        prisma.disposalDetail.aggregate({ where: { batchId: batch.id, disposal: { status: "WAITING_APPROVAL" } }, _sum: { quantity: true } }),
      ]);
      const codes = await referenceCodes(movements);
      return ok({
        ...clean(item),
        supplierName: poLine?.po.supplier.supplierName,
        retailPrice: item.retailPrice,
        pendingDisposalQty: pending._sum.quantity ?? 0,
        movements: movements.map((m) => ({
          id: Number(m.id),
          batchId: m.batchId,
          referenceType: m.referenceType,
          referenceId: Number(m.referenceId),
          quantityChange: m.quantityChange,
          balanceAfter: m.balanceAfter,
          reason: m.reason,
          createdBy: m.createdBy,
          createdAt: isoVN(m.createdAt),
          createdByName: m.user?.fullName,
          referenceCode: referenceCodeOf(codes, m),
        })),
      }, "Lấy chi tiết lô thành công");
    },
  },
];

export { dateOnly };
