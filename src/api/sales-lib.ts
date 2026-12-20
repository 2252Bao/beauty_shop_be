import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { HttpError, num, numOrNull } from "../core/http";
import { compactDayVN, dateOnly, dayVN, isoVN } from "../core/time";
import { calculateOrder, type PricedLine, type PricingResult, type Product as DomainProduct } from "../domain/pricing";
import { compareFefo, expiryStatusForProduct } from "../domain/stock/batch";
import type { CartInput, LotAllocation, OrderQuote, QuoteLine } from "../types/pos";
import { expiryFieldsOf } from "./catalog";
import { loyaltySettings, tierRank, type LoyaltySettings } from "./loyalty-lib";
import { buildUsageIndex, loadPromotions, toDomainPromotions } from "./promo-lib";
import { activeCheckIds, locationSellableQty, nextDailyCode, toBatch } from "./stock-lib";
import { transferPaymentOf } from "./payment-lib";

type Db = Prisma.TransactionClient | typeof prisma;
export type SnapshotBatch = ReturnType<typeof toBatch>;

/** Sản phẩm dạng gọn dùng khi tính giá / POS. */
export interface SnapshotProduct {
  id: number;
  sku: string;
  barcode: string | null;
  productName: string;
  retailPrice: number;
  taxRate: number;
  isSellable: boolean;
  status: string;
  brandId: number;
  brandCode: string;
  brandName: string;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  expiry: ReturnType<typeof expiryFieldsOf>;
}

export async function loadProducts(db: Db, where: Prisma.ProductWhereInput = {}): Promise<SnapshotProduct[]> {
  const rows = await db.product.findMany({ where, include: { brand: true, category: true }, orderBy: { id: "asc" } });
  return rows.map((p) => ({
    id: p.id, sku: p.sku, barcode: p.barcode, productName: p.productName, retailPrice: num(p.retailPrice), taxRate: num(p.taxRate),
    isSellable: p.isSellable, status: p.status, brandId: p.brandId, brandCode: p.brand.brandCode, brandName: p.brand.brandName,
    categoryId: p.categoryId, categoryCode: p.category.categoryCode, categoryName: p.category.categoryName, expiry: expiryFieldsOf(p),
  }));
}

/** Sản phẩm được bán ở POS: đang kinh doanh và không phải tester hãng (luật 34). */
export const isPosSellable = (p: SnapshotProduct) => p.status === "ACTIVE" && p.isSellable !== false;

/** Làm tròn VND đến 1.000đ: phần dư ≥ 500đ làm tròn lên, < 500đ làm tròn xuống (giống `utils/format.ts` của FE). */
export function roundVnd1000(amount: number): number {
  const abs = Math.abs(amount);
  const remainder = abs % 1000;
  const base = Math.floor(abs / 1000) * 1000;
  const rounded = remainder >= 500 ? base + 1000 : base;
  return amount < 0 ? -rounded : rounded;
}

/** Số tiền thực thu/chi: chỉ tiền mặt mới làm tròn đến 1.000đ; chuyển khoản, thẻ, đổi hàng giữ nguyên. */
export const settlementAmount = (amount: number, method: string | null | undefined): number =>
  method === "CASH" ? roundVnd1000(amount) : amount;

/**
 * Đọc lô cho bán hàng/trả hàng. Khóa kiểm kê chỉ còn hiệu lực khi phiếu đang chạy (giống GET /stock/batches),
 * nên khóa của phiếu đã xong/hủy được bỏ qua.
 */
export async function loadSaleBatches(db: Db, where: Prisma.BatchWhereInput = {}): Promise<SnapshotBatch[]> {
  const [rows, active] = await Promise.all([db.batch.findMany({ where }), activeCheckIds(db)]);
  return rows.map((row) => {
    const b = toBatch(row);
    return {
      ...b,
      lockedByCheckId: b.lockedByCheckId && active.has(b.lockedByCheckId) ? b.lockedByCheckId : null,
      displayLockedByCheckId: b.displayLockedByCheckId && active.has(b.displayLockedByCheckId) ? b.displayLockedByCheckId : null,
    };
  });
}

/**
 * Các lô bán được theo FEFO (còn hạn, vị trí không khóa, còn hàng khả dụng; luật 24-26).
 * `takeFromDisplay`: undefined = cả kho và kệ, true = chỉ kệ, false = chỉ kho.
 */
export function sellableBatches(batches: SnapshotBatch[], productId: number, today: string, takeFromDisplay?: boolean) {
  return batches.filter((b) => b.productId === productId && locationSellableQty(b, today, takeFromDisplay) > 0).sort(compareFefo);
}
export const sellableTotal = (batches: SnapshotBatch[], productId: number, today: string, takeFromDisplay?: boolean) =>
  sellableBatches(batches, productId, today, takeFromDisplay).reduce((n, b) => n + locationSellableQty(b, today, takeFromDisplay), 0);

/** Số bán được trong kho và trên kệ của một sản phẩm (hiện ở POS để thu ngân chọn nơi lấy hàng). */
export const locationTotals = (batches: SnapshotBatch[], productId: number, today: string) => ({
  warehouseQty: sellableTotal(batches, productId, today, false),
  displayQty: sellableTotal(batches, productId, today, true),
});

export const nearExpiryOf = (expDate: string, today: string, p: SnapshotProduct) =>
  expiryStatusForProduct(expDate, today, p.expiry) === "NEAR_EXPIRY";

function domainProducts(products: SnapshotProduct[], batches: SnapshotBatch[]): Map<number, DomainProduct> {
  const map = new Map<number, DomainProduct>();
  for (const p of products) {
    const own = batches.filter((b) => b.productId === p.id && b.onHandQty > 0);
    const onHand = own.reduce((n, b) => n + b.onHandQty, 0);
    const avgCost = onHand > 0 ? Math.round(own.reduce((s, b) => s + b.costPrice * b.onHandQty, 0) / onHand) : 0;
    map.set(p.id, {
      id: p.id, retailPrice: p.retailPrice, costPrice: avgCost, brandId: p.brandId, categoryId: p.categoryId,
      isSellable: p.isSellable, taxRate: p.taxRate,
    });
  }
  return map;
}

/** Ảnh chụp dữ liệu cần để tính giá (đọc một lần, tính trong bộ nhớ bằng `domain/pricing`). */
export interface SalesSnapshot {
  products: SnapshotProduct[];
  batches: SnapshotBatch[];
  promotions: Awaited<ReturnType<typeof loadPromotions>>;
  usage: Awaited<ReturnType<typeof buildUsageIndex>>;
  settings: LoyaltySettings;
  domainProducts: Map<number, DomainProduct>;
}

export async function loadSnapshot(db: Db = prisma): Promise<SalesSnapshot> {
  const [products, batches, promotions, usage, settings] = await Promise.all([
    loadProducts(db),
    loadSaleBatches(db),
    loadPromotions(db),
    buildUsageIndex(db),
    loyaltySettings(db),
  ]);
  return { products, batches, promotions, usage, settings, domainProducts: domainProducts(products, batches) };
}

export interface CartCustomer {
  id: number;
  fullName: string;
  phoneNumber: string;
  status: string;
  rewardPoints: number;
  tierCode: string;
  tierDiscountRate: number;
}

export async function loadCustomer(db: Db, customerId: number | null): Promise<CartCustomer | null> {
  if (customerId === null || customerId === undefined) return null;
  const c = await db.customer.findUnique({ where: { id: customerId }, include: { tier: true } });
  if (!c) throw new HttpError(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng");
  return {
    id: c.id, fullName: c.fullName, phoneNumber: c.phoneNumber, status: c.status, rewardPoints: c.rewardPoints,
    tierCode: c.tier.tierCode, tierDiscountRate: num(c.tier.discountRate),
  };
}

export interface EngineResult {
  quote: OrderQuote;
  pricing: PricingResult;
  allocations: LotAllocation[][];
  customer: CartCustomer | null;
  /** Dòng đổi lô thủ công khác lô FEFO đầu tiên (ghi OVERRIDE_FEFO, luật 27). */
  overrides: { productId: number; lotCode: string }[];
}

const INVALID_VOUCHER_HINTS = ["không hợp lệ hoặc đã hết lượt", "cần đơn từ"];

/**
 * Tính giá + phân bổ lô FEFO cho giỏ hàng (port 1-1 từ `mocks/sales-engine.ts` của FE).
 * Chỉ đọc. Giá luôn do `domain/pricing` tính.
 */
export function priceCart(
  snap: SalesSnapshot, customer: CartCustomer | null, cart: CartInput, now: Date, options: { exchangeCreditAmount?: number } = {},
): EngineResult {
  const productById = new Map(snap.products.map((p) => [p.id, p]));
  const today = dayVN(now);

  // Gộp dòng trùng sản phẩm; dòng có đổi lô thủ công giữ lô đó; `takeFromDisplay` = nơi lấy hàng thu ngân chọn.
  const merged = new Map<number, { quantity: number; batchId: number | null; takeFromDisplay?: boolean }>();
  for (const item of cart.items) {
    const product = productById.get(item.productId);
    if (!product) throw new HttpError(404, "POS_PRODUCT_NOT_FOUND", `Không tìm thấy sản phẩm #${item.productId}`);
    if (!isPosSellable(product)) throw new HttpError(422, "POS_PRODUCT_NOT_SELLABLE", `${product.productName} không được bán tại quầy`);
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new HttpError(422, "POS_QUANTITY_INVALID", "Số lượng phải là số nguyên lớn hơn 0");
    }
    const prev = merged.get(item.productId);
    merged.set(item.productId, {
      quantity: (prev?.quantity ?? 0) + item.quantity,
      batchId: item.batchId ?? prev?.batchId ?? null,
      takeFromDisplay: item.takeFromDisplay ?? prev?.takeFromDisplay,
    });
  }
  if (customer && customer.status !== "ACTIVE") {
    throw new HttpError(422, "POS_CUSTOMER_INACTIVE", "Khách hàng đã bị khóa ưu đãi, không thể gắn vào đơn");
  }

  const cartQty = new Map([...merged].map(([id, v]) => [id, v.quantity]));
  const pricing = calculateOrder({
    cart: [...merged].map(([productId, v]) => ({ productId, quantity: v.quantity })),
    products: snap.domainProducts,
    promotions: toDomainPromotions(snap.promotions, customer?.id ?? null, snap.usage),
    customer: customer ? { id: customer.id, tierRank: tierRank(customer.tierCode), tierDiscountRate: customer.tierDiscountRate, points: customer.rewardPoints } : null,
    voucherCode: cart.voucherCode ? cart.voucherCode.trim().toUpperCase() : null,
    pointsRequested: Math.max(0, Math.floor(cart.pointsRequested)),
    now,
    settings: { pointRedeemValue: snap.settings.redeemValue, pointMaxRedeemPercent: snap.settings.maxRedeemPercent },
    hasStock: (productId, quantity) => sellableTotal(snap.batches, productId, today) - (cartQty.get(productId) ?? 0) >= quantity,
  });
  const messages = [...pricing.messages];

  // Phân bổ lô: lô thu ngân chọn tay (nếu có) đứng đầu, còn lại theo FEFO.
  const remaining = new Map<number, number>();
  const orderOf = new Map<number, SnapshotBatch[]>();
  const overrides: { productId: number; lotCode: string }[] = [];
  const overrideBatch = new Map<number, number>();
  const issues: OrderQuote["issues"] = [];
  const forProduct = (productId: number) => {
    const existing = orderOf.get(productId);
    if (existing) return existing;
    const takeFromDisplay = merged.get(productId)?.takeFromDisplay;
    const fefo = sellableBatches(snap.batches, productId, today, takeFromDisplay);
    const manualId = merged.get(productId)?.batchId ?? null;
    let ordered = fefo;
    if (manualId !== null) {
      const manual = snap.batches.find((b) => b.id === manualId && b.productId === productId);
      const name = productById.get(productId)?.productName ?? `#${productId}`;
      if (!manual || manual.expDate < today || locationSellableQty(manual, today, takeFromDisplay) <= 0) {
        messages.push(`${name}: ${manual ? `Lô ${manual.lotCode}` : "Lô đã chọn"} không còn bán được, hệ thống tự chọn lô theo FEFO`);
      } else {
        ordered = [manual, ...fefo.filter((b) => b.id !== manual.id)];
        if (fefo[0] && fefo[0].id !== manual.id) {
          overrides.push({ productId, lotCode: manual.lotCode });
          overrideBatch.set(productId, manual.id);
        }
      }
    }
    for (const b of ordered) remaining.set(b.id, locationSellableQty(b, today, takeFromDisplay));
    orderOf.set(productId, ordered);
    return ordered;
  };

  const allocations: LotAllocation[][] = pricing.lines.map((line) => {
    const out: LotAllocation[] = [];
    let need = line.quantity;
    for (const b of forProduct(line.productId)) {
      if (need <= 0) break;
      const free = remaining.get(b.id) ?? 0;
      if (free <= 0) continue;
      const take = Math.min(free, need);
      remaining.set(b.id, free - take);
      need -= take;
      out.push({ batchId: b.id, lotCode: b.lotCode, expDate: b.expDate, quantity: take, overridden: overrideBatch.get(line.productId) === b.id });
    }
    if (need > 0) {
      const name = productById.get(line.productId)?.productName ?? `#${line.productId}`;
      const source = merged.get(line.productId)?.takeFromDisplay;
      const message = source === undefined
        ? `${name}: không đủ tồn bán được (thiếu ${need})`
        : `${name}: không đủ hàng ${source ? "trên kệ" : "trong kho"} (thiếu ${need}). Hãy đổi vị trí lấy hàng.`;
      if (!issues.some((i) => i.productId === line.productId && i.message === message)) issues.push({ productId: line.productId, message });
    }
    return out;
  });

  const promotionName = (id: number | null) => (id === null ? null : (snap.promotions.find((p) => p.id === id)?.promotionName ?? null));
  const lines: QuoteLine[] = pricing.lines.map((l: PricedLine, i) => {
    const product = productById.get(l.productId)!;
    return {
      key: `${l.productId}-${i}`, productId: l.productId, sku: product.sku, productName: product.productName, quantity: l.quantity,
      ...locationTotals(snap.batches, l.productId, today),
      unitPrice: l.unitPrice, lineType: l.lineType, linePromotionId: l.linePromotionId, linePromotionName: promotionName(l.linePromotionId),
      promoGroupNo: l.promoGroupNo, lineDiscount: l.lineDiscount, tierDiscount: l.tierDiscount, orderDiscount: l.orderDiscount,
      pointsDiscount: l.pointsDiscount, lineTotal: l.lineTotal, taxAmount: l.taxAmount, allocations: allocations[i],
    };
  });

  const settings = snap.settings;
  const credit = options.exchangeCreditAmount ?? 0;
  const afterOrderLevel = pricing.totalAmount + pricing.pointsDiscountAmount;
  const maxByPercent = Math.floor(((afterOrderLevel * settings.maxRedeemPercent) / 100) / settings.redeemValue);
  // Số còn phải thu chưa làm tròn. Làm tròn tiền mặt chỉ áp lúc thanh toán (`settlementAmount`), không đổi giá trị hàng.
  const amountDue = pricing.totalAmount - credit;

  const quote: OrderQuote = {
    lines,
    subtotalAmount: pricing.subtotalAmount,
    lineDiscountAmount: pricing.lineDiscountAmount,
    tierDiscountAmount: pricing.tierDiscountAmount,
    orderPromotionId: pricing.orderPromotionId,
    orderPromotionName: promotionName(pricing.orderPromotionId),
    orderDiscountAmount: pricing.orderDiscountAmount,
    pointsUsed: pricing.pointsUsed,
    pointsDiscountAmount: pricing.pointsDiscountAmount,
    discountAmount: pricing.discountAmount,
    taxAmount: pricing.taxAmount,
    totalAmount: pricing.totalAmount,
    exchangeCreditAmount: credit,
    amountDue,
    messages,
    issues,
    pointsToEarn: customer ? Math.floor(Math.max(0, amountDue) / settings.earnAmount) : 0,
    maxRedeemablePoints: customer ? Math.max(0, Math.min(customer.rewardPoints, maxByPercent)) : 0,
  };
  return { quote, pricing, allocations, customer, overrides };
}

/** Lý do voucher không dùng được lúc hoàn tất (luật 12: kiểm lại lượt). */
export function voucherRejection(cart: CartInput, quote: OrderQuote): string | null {
  if (!cart.voucherCode) return null;
  return quote.messages.find((m) => INVALID_VOUCHER_HINTS.some((h) => m.includes(h))) ?? null;
}

// ---------------- Ca, đơn, phiếu trả: chuyển sang dạng FE ----------------

export const shiftInclude = {
  cashier: { select: { fullName: true } },
  handoverUser: { select: { fullName: true } },
} satisfies Prisma.CashierShiftInclude;
type ShiftRow = Prisma.CashierShiftGetPayload<{ include: typeof shiftInclude }>;

/** `CashierShift` của FE. */
export function toShift(s: ShiftRow) {
  return {
    shiftId: s.id,
    shiftCode: s.shiftCode,
    cashierId: s.cashierId,
    cashierName: s.cashier.fullName,
    openedAt: isoVN(s.openedAt),
    openingCash: num(s.openingCash),
    status: s.status as "OPEN" | "CLOSED",
    closedAt: isoVN(s.closedAt),
    expectedCash: numOrNull(s.expectedCash),
    actualCash: numOrNull(s.actualCash),
    differenceAmount: numOrNull(s.differenceAmount),
    note: s.note,
    handoverConfirmedBy: s.handoverConfirmedBy,
    handoverConfirmedByName: s.handoverUser?.fullName ?? null,
  };
}

export async function currentShiftOf(db: Db, userId: number) {
  const shift = await db.cashierShift.findFirst({ where: { cashierId: userId, status: "OPEN" }, include: shiftInclude });
  if (!shift) throw new HttpError(409, "POS_SHIFT_NOT_OPEN", "Chưa mở ca làm việc, không thể lập đơn");
  return shift;
}

/** Tổng hợp tiền của ca (không lưu). Tiền kỳ vọng = đầu ca + tiền mặt thu của đơn CASH − tiền hoàn CASH. */
export async function summarizeShift(db: Db, shift: { id: number; openingCash: unknown }) {
  const [orders, returns] = await Promise.all([
    db.order.findMany({ where: { shiftId: shift.id }, select: { status: true, paymentMethod: true, totalAmount: true, exchangeCreditAmount: true } }),
    db.returnOrder.findMany({ where: { shiftId: shift.id, status: "COMPLETED" }, select: { refundMethod: true, totalRefundAmount: true } }),
  ]);
  const completed = orders.filter((o) => o.status === "COMPLETED");
  const due = (o: (typeof completed)[number]) => num(o.totalAmount) - num(o.exchangeCreditAmount);
  const byMethod = (m: string) => completed.filter((o) => o.paymentMethod === m).reduce((s, o) => s + due(o), 0);
  const cashCollected = byMethod("CASH");
  const cashRefunded = returns.filter((r) => r.refundMethod === "CASH").reduce((s, r) => s + num(r.totalRefundAmount), 0);
  return {
    orderCount: completed.length,
    returnCount: returns.length,
    draftCount: orders.filter((o) => o.status === "DRAFT" || o.status === "PENDING_PAYMENT").length,
    cashSales: cashCollected,
    transferSales: byMethod("BANK_TRANSFER"),
    cardSales: byMethod("CARD"),
    cashCollected,
    cashRefunded,
    expectedCash: num(shift.openingCash) + cashCollected - cashRefunded,
    totalSales: completed.reduce((s, o) => s + num(o.totalAmount), 0),
    totalRefunded: returns.reduce((s, r) => s + num(r.totalRefundAmount), 0),
  };
}

export const orderInclude = {
  cashier: { select: { fullName: true } },
  customer: { select: { fullName: true, phoneNumber: true } },
  orderPromotion: { select: { promotionName: true, promotionType: true, voucherCode: true } },
  orderDetails: { include: { product: { select: { sku: true, productName: true } }, batch: { select: { lotCode: true, expDate: true } } }, orderBy: { id: "asc" } },
  pointHistories: { where: { actionType: "EARN" }, select: { pointsChanged: true } },
} satisfies Prisma.OrderInclude;
export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** `OrderRecord` của FE. */
export function toOrderRecord(o: OrderRow) {
  const draftCart = (o.draftCart ?? null) as unknown as (CartInput & { amountReceived?: number | null }) | null;
  const payment = o.status === "PENDING_PAYMENT" && o.paymentMethod === "BANK_TRANSFER"
    ? {
        ...transferPaymentOf(o.orderCode, num(o.totalAmount) - num(o.exchangeCreditAmount)),
        status: o.paymentStatus ?? "PENDING",
        transactionId: o.paymentTransactionId,
      }
    : null;
  return {
    id: o.id,
    orderCode: o.orderCode,
    shiftId: o.shiftId,
    cashierId: o.cashierId,
    cashierName: o.cashier.fullName,
    customerId: o.customerId,
    customerName: o.customer?.fullName ?? null,
    customerPhone: o.customer?.phoneNumber ?? null,
    policyId: o.policyId,
    orderPromotionId: o.orderPromotionId,
    orderPromotionName: o.orderPromotion?.promotionName ?? null,
    voucherCode: o.status === "DRAFT"
      ? (draftCart?.voucherCode ?? null)
      : (o.orderPromotion?.promotionType === "VOUCHER" ? o.orderPromotion.voucherCode : null),
    subtotalAmount: num(o.subtotalAmount),
    lineDiscountAmount: num(o.lineDiscountAmount),
    tierDiscountAmount: num(o.tierDiscountAmount),
    orderDiscountAmount: num(o.orderDiscountAmount),
    pointsUsed: o.pointsUsed,
    pointsDiscountAmount: num(o.pointsDiscountAmount),
    discountAmount: num(o.discountAmount),
    taxAmount: num(o.taxAmount),
    totalAmount: num(o.totalAmount),
    roundingAdjustment: num(o.roundingAdjustment),
    exchangeReturnId: o.exchangeReturnId,
    exchangeCreditAmount: num(o.exchangeCreditAmount),
    paymentMethod: o.paymentMethod as "CASH" | "BANK_TRANSFER" | "CARD" | null,
    amountReceived: numOrNull(o.amountReceived),
    changeDue: numOrNull(o.changeDue),
    payment,
    status: o.status as "DRAFT" | "PENDING_PAYMENT" | "COMPLETED" | "CANCELLED",
    createdAt: isoVN(o.createdAt),
    completedAt: isoVN(o.completedAt),
    pointsEarned: o.pointHistories.reduce((s, p) => s + p.pointsChanged, 0),
    lines: o.orderDetails.map((l) => ({
      id: Number(l.id),
      productId: l.productId,
      sku: l.product.sku,
      productName: l.product.productName,
      batchId: l.batchId,
      lotCode: l.batch.lotCode,
      expDate: dateOnly(l.batch.expDate),
      quantity: l.quantity,
      stockLocation: l.sourceLocation as "WAREHOUSE" | "DISPLAY" | "MIXED",
      ...(l.warehouseBefore !== null ? { warehouseBefore: l.warehouseBefore } : {}),
      ...(l.displayBefore !== null ? { displayBefore: l.displayBefore } : {}),
      unitPrice: num(l.unitPrice),
      costPrice: num(l.costPrice),
      taxRate: num(l.taxRate),
      taxAmount: num(l.taxAmount),
      lineType: l.lineType as "NORMAL" | "GIFT",
      linePromotionId: l.linePromotionId,
      promoGroupNo: l.promoGroupNo,
      lineDiscount: num(l.lineDiscount),
      tierDiscount: num(l.tierDiscount),
      orderDiscount: num(l.orderDiscount),
      pointsDiscount: num(l.pointsDiscount),
      lineTotal: num(l.lineTotal),
    })),
    draftCart: o.status === "DRAFT" ? draftCart : null,
  };
}
export type OrderRecordView = ReturnType<typeof toOrderRecord>;

export function toOrderListItem(o: OrderRow) {
  const { lines, draftCart: _d, ...rest } = toOrderRecord(o);
  return { ...rest, lineCount: lines.length };
}

export const returnInclude = {
  originalOrder: { select: { orderCode: true } },
  processedUser: { select: { fullName: true } },
  exchangeOrders: { select: { id: true, orderCode: true, status: true } },
  details: {
    include: { orderDetail: { include: { product: { select: { sku: true, productName: true } } } }, batch: { select: { lotCode: true } } },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.ReturnOrderInclude;
export type ReturnRow = Prisma.ReturnOrderGetPayload<{ include: typeof returnInclude }>;

/** `ReturnOrderRecord` của FE. */
export function toReturnRecord(r: ReturnRow) {
  const exchange = r.exchangeOrders.find((o) => o.status === "COMPLETED") ?? null;
  return {
    id: r.id,
    returnCode: r.returnCode,
    originalOrderId: r.originalOrderId,
    originalOrderCode: r.originalOrder.orderCode,
    shiftId: r.shiftId,
    processedBy: r.processedBy,
    processedByName: r.processedUser.fullName,
    returnReason: r.returnReason as "DEFECTIVE" | "CHANGE_OF_MIND",
    returnNote: r.returnNote,
    totalRefundAmount: num(r.totalRefundAmount),
    roundingAdjustment: num(r.roundingAdjustment),
    refundMethod: (r.refundMethod ?? "CASH") as "CASH" | "BANK_TRANSFER" | "EXCHANGE",
    pointsRevoked: r.pointsRevoked,
    status: r.status as "COMPLETED" | "CANCELLED",
    createdAt: isoVN(r.createdAt),
    lines: r.details.map((l) => ({
      id: l.id,
      orderDetailId: Number(l.orderDetailId),
      productId: l.orderDetail.productId,
      sku: l.orderDetail.product.sku,
      productName: l.orderDetail.product.productName,
      batchId: l.batchId,
      lotCode: l.batch.lotCode,
      quantity: l.quantity,
      lineKind: l.lineKind as "RETURN" | "GIFT_CHARGE",
      refundAmount: num(l.refundAmount),
      unitCost: num(l.unitCost),
      itemCondition: l.itemCondition as "INTACT" | "DAMAGED_OR_OPENED",
    })),
    exchangeOrderId: exchange?.id ?? null,
    exchangeOrderCode: exchange?.orderCode ?? null,
  };
}
export type ReturnRecordView = ReturnType<typeof toReturnRecord>;

export function toReturnListItem(r: ReturnRow) {
  const { lines, ...rest } = toReturnRecord(r);
  return { ...rest, lineCount: lines.length };
}

export const nextOrderCode = (db: Db, now: Date) => nextDailyCode("HD", compactDayVN(now), 4, async (head) =>
  (await db.order.findMany({ where: { orderCode: { startsWith: head } }, select: { orderCode: true } })).map((o) => o.orderCode));

export const nextReturnCode = (db: Db, now: Date) => nextDailyCode("RET", compactDayVN(now), 4, async (head) =>
  (await db.returnOrder.findMany({ where: { returnCode: { startsWith: head } }, select: { returnCode: true } })).map((r) => r.returnCode));

/** Giá trị hàng trả được trừ vào đơn đổi. */
export async function exchangeCreditOf(db: Db, exchangeReturnId: number | null | undefined): Promise<number> {
  if (!exchangeReturnId) return 0;
  const ret = await db.returnOrder.findUnique({ where: { id: exchangeReturnId }, include: { exchangeOrders: { select: { status: true } } } });
  if (!ret) throw new HttpError(404, "RET_NOT_FOUND", "Không tìm thấy phiếu trả để đổi hàng");
  if (ret.refundMethod !== "EXCHANGE") throw new HttpError(422, "RET_NOT_EXCHANGE", "Phiếu trả này không phải phiếu đổi hàng");
  if (ret.exchangeOrders.some((o) => o.status === "COMPLETED")) {
    throw new HttpError(409, "RET_EXCHANGE_ALREADY_USED", "Phiếu trả này đã được dùng để mua hàng đổi");
  }
  return num(ret.totalRefundAmount);
}
