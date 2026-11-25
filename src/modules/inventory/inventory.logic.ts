import { daysBetween, dateOnly } from "../../utils/date";

export type ExpiryStatus = "EXPIRED" | "NEAR_EXPIRY" | "VALID";

/**
 * UC06: hạn trước hôm nay = hết hạn; từ hôm nay đến N ngày tới = cận hạn
 * (hàng còn dùng được hết ngày ghi trên hạn); còn lại = còn hạn.
 */
export function expiryStatusOf(expDate: string, today: string, warnDays: number): ExpiryStatus {
  const days = daysBetween(today, expDate);
  if (days < 0) return "EXPIRED";
  if (days <= warnDays) return "NEAR_EXPIRY";
  return "VALID";
}

/** DATABASE.md: bán được = tồn - chặn, chỉ khi chưa hết hạn và lô không bị khóa kiểm kho. */
export function availableQtyOf(
  b: { onHandQty: number; blockedQty: number },
  status: ExpiryStatus,
  isLocked: boolean,
): number {
  if (status === "EXPIRED" || isLocked) return 0;
  return Math.max(0, b.onHandQty - b.blockedQty);
}

export interface BatchLike {
  id?: number;
  lotCode?: string;
  mfgDate?: Date | null;
  expDate: Date;
  costPrice?: unknown;
  onHandQty: number;
  warehouseQuantity?: number;
  blockedQty: number;
  lockedByCheckId: number | null;
}

export function describeBatch(b: BatchLike, today: string, warnDays: number) {
  const exp = dateOnly(b.expDate);
  const status = expiryStatusOf(exp, today, warnDays);
  const isLocked = b.lockedByCheckId !== null;
  const warehouseQuantity = b.warehouseQuantity ?? b.onHandQty;
  const displayQuantity = Math.max(0, b.onHandQty - warehouseQuantity);
  return {
    batchId: b.id,
    lotCode: b.lotCode,
    mfgDate: b.mfgDate ? dateOnly(b.mfgDate) : null,
    expDate: exp,
    daysLeft: daysBetween(today, exp), // âm nếu đã hết hạn
    status,
    isLocked,
    costPrice: b.costPrice === undefined ? undefined : Number(b.costPrice),
    onHandQty: b.onHandQty,
    totalQuantity: b.onHandQty,
    warehouseQuantity,
    displayQuantity,
    blockedQty: b.blockedQty,
    availableQty: availableQtyOf(b, status, isLocked),
  };
}

/** Tổng hợp tồn của một sản phẩm từ các lô (UC05 bước 3). */
export function summarizeBatches(batches: BatchLike[], today: string, warnDays: number) {
  let onHandQty = 0;
  let blockedQty = 0;
  let availableQty = 0;
  let expiredQty = 0;
  let nearExpiryQty = 0;
  let batchCount = 0;
  let warehouseQuantity = 0;
  let displayQuantity = 0;
  for (const b of batches) {
    const d = describeBatch(b, today, warnDays);
    onHandQty += b.onHandQty;
    warehouseQuantity += d.warehouseQuantity ?? 0;
    displayQuantity += d.displayQuantity ?? 0;
    blockedQty += b.blockedQty;
    availableQty += d.availableQty;
    if (b.onHandQty > 0) batchCount += 1;
    if (d.status === "EXPIRED") expiredQty += b.onHandQty;
    if (d.status === "NEAR_EXPIRY") nearExpiryQty += b.onHandQty;
  }
  return {
    onHandQty,
    totalQuantity: onHandQty,
    warehouseQuantity,
    displayQuantity,
    blockedQty,
    availableQty,
    expiredQty,
    nearExpiryQty,
    batchCount,
  };
}
