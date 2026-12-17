import type { Batch, Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { HttpError, num } from "../core/http";
import { dateOnly, isoVN } from "../core/time";

export type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export type StockReferenceType =
  | "PURCHASE" | "SALE" | "RETURN" | "CHECK_ADJUST" | "DISPOSAL" | "TESTER" | "SUPPLIER_RETURN" | "TRANSFER";

/** Vị trí của hàng trong một lô. MIXED = lấy kho trước rồi tới kệ (bán hàng không chỉ định vị trí). */
export type StockLocation = "WAREHOUSE" | "DISPLAY" | "MIXED";

/** `Batch` dạng FE (types/stock.ts). */
export function toBatch(b: Batch) {
  return {
    id: b.id,
    productId: b.productId,
    lotCode: b.lotCode,
    mfgDate: dateOnly(b.mfgDate),
    expDate: dateOnly(b.expDate),
    costPrice: num(b.costPrice),
    onHandQty: b.onHandQty,
    warehouseQty: b.warehouseQuantity,
    blockedQty: b.blockedQty,
    lockedByCheckId: b.lockedByCheckId,
    displayLockedByCheckId: b.displayLockedByCheckId,
    createdAt: isoVN(b.createdAt),
  };
}

// ---- Tồn theo vị trí (khớp mocks/stock-ledger.ts + sales-engine.ts của FE) ----
// Tồn kệ = onHand - warehouse. Lượng cách ly (blocked) tính vào kho trước, phần vượt mới trừ vào kệ.

type LocationQty = { onHandQty: number; warehouseQty: number; blockedQty: number };
type LocationLock = { lockedByCheckId?: number | null; displayLockedByCheckId?: number | null };

/** Chuyển `Batch` của Prisma (cột `warehouseQuantity`) sang dạng dùng cho các hàm vị trí. */
export const locationOf = (b: Pick<Batch, "onHandQty" | "warehouseQuantity" | "blockedQty">): LocationQty =>
  ({ onHandQty: b.onHandQty, warehouseQty: b.warehouseQuantity, blockedQty: b.blockedQty });

/** Tồn kệ của lô. */
export const displayQtyOf = (b: LocationQty): number => b.onHandQty - b.warehouseQty;

/** Hàng trong kho còn dùng được (đã trừ cách ly). */
export const warehouseAvailable = (b: LocationQty): number => Math.max(0, b.warehouseQty - b.blockedQty);

/** Hàng trên kệ còn dùng được (chỉ trừ phần cách ly vượt quá tồn kho). */
export const displayAvailable = (b: LocationQty): number =>
  Math.max(0, b.onHandQty - b.warehouseQty - Math.max(0, b.blockedQty - b.warehouseQty));

/**
 * Số bán được của lô theo vị trí. `takeFromDisplay`: undefined = cả hai nơi, true = chỉ kệ, false = chỉ kho.
 * Lô hết hạn = 0; vị trí đang khóa kiểm kê không tính.
 */
export function locationSellableQty(
  b: LocationQty & LocationLock & { expDate: string }, today: string, takeFromDisplay?: boolean,
): number {
  if (b.expDate < today || b.onHandQty - b.blockedQty <= 0) return 0;
  const wh = b.lockedByCheckId ? 0 : warehouseAvailable(b);
  const dp = b.displayLockedByCheckId ? 0 : displayAvailable(b);
  if (takeFromDisplay === undefined) return wh + dp;
  return takeFromDisplay ? dp : wh;
}

export async function findBatchById(db: Db, batchId: number): Promise<Batch> {
  const batch = await db.batch.findUnique({ where: { id: batchId } });
  if (!batch) throw new HttpError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
  return batch;
}

/**
 * Lô đang khóa kiểm kê tại vị trí `location` thì không nhập/xuất/bán thêm ở vị trí đó.
 * WAREHOUSE chỉ xét khóa kho, DISPLAY chỉ xét khóa kệ, MIXED (mặc định) xét cả hai.
 */
export function assertBatchNotLocked(
  batch: Pick<Batch, "lockedByCheckId" | "lotCode"> & { displayLockedByCheckId?: number | null },
  location: StockLocation = "MIXED",
) {
  if ((location !== "DISPLAY" && batch.lockedByCheckId) || (location !== "WAREHOUSE" && batch.displayLockedByCheckId)) {
    throw new HttpError(409, "STK_BATCH_LOCKED", `Lô ${batch.lotCode} đang bị khóa để kiểm kho`);
  }
}

export interface StockChange {
  batchId: number;
  /** Có dấu: nhập/trả (+), bán/hủy (−), kiểm kho (±). Khác 0. */
  change: number;
  /**
   * Nơi phát sinh biến động. Bỏ trống = tại kho (nhập hàng, trả hàng, xuất hủy...).
   * DISPLAY: chỉ đổi tồn kệ. MIXED khi giảm: trừ kho trước (phần khả dụng), thiếu thì trừ kệ.
   */
  location?: StockLocation;
  referenceType: StockReferenceType;
  referenceId: number;
  reason?: string | null;
  userId?: number | null;
  /** Đổi giá vốn lô cùng lúc (nhập thêm vào lô đã có — bình quân gia quyền). */
  costPrice?: number;
  createdAt?: Date;
}

/**
 * Phần của `change` rơi vào tồn kho. DISPLAY → 0; MIXED khi giảm → trừ kho trước (tối đa phần khả dụng),
 * phần còn lại trừ kệ; còn lại (WAREHOUSE / bỏ trống / tăng) → toàn bộ vào kho.
 * Ví dụ: kho 5 (cách ly 1), kệ 10, bán MIXED 7 → kho -4, kệ -3.
 */
export function warehouseChangeOf(b: LocationQty, change: number, location?: StockLocation): number {
  if (location === "DISPLAY") return 0;
  if (location === "MIXED" && change < 0) return -Math.min(-change, warehouseAvailable(b));
  return change;
}

/**
 * Mọi thay đổi `onHandQty` đi qua đây để luôn có một dòng thẻ kho cùng giao dịch (luật 28)
 * và giữ `0 ≤ blocked ≤ onHand`. Ném 422 nếu tồn âm.
 */
export async function applyStockChange(tx: Tx, input: StockChange) {
  const { change } = input;
  if (!Number.isInteger(change) || change === 0) {
    throw new HttpError(422, "STK_QUANTITY_INVALID", "Số lượng biến động phải là số nguyên khác 0");
  }
  const batch = await findBatchById(tx, input.batchId);
  if (input.referenceType !== "CHECK_ADJUST") assertBatchNotLocked(batch, input.location);
  const loc = locationOf(batch);
  const next = batch.onHandQty + change;
  if (change < 0 && input.location === "WAREHOUSE" && -change > warehouseAvailable(loc)) {
    throw new HttpError(422, "STK_LOCATION_INSUFFICIENT", `Lô ${batch.lotCode} không đủ hàng khả dụng trong kho`);
  }
  if (change < 0 && input.location === "DISPLAY" && -change > displayAvailable(loc)) {
    throw new HttpError(422, "STK_LOCATION_INSUFFICIENT", `Lô ${batch.lotCode} không đủ hàng khả dụng trên kệ`);
  }
  const warehouseChange = warehouseChangeOf(loc, change, input.location);
  const warehouseNext = batch.warehouseQuantity + warehouseChange;
  if (next < 0) {
    throw new HttpError(422, "STK_INSUFFICIENT_STOCK", `Lô ${batch.lotCode} không đủ tồn (còn ${batch.onHandQty})`);
  }
  if (warehouseNext < 0 || warehouseNext > next) {
    throw new HttpError(422, "STK_LOCATION_INSUFFICIENT",
      `Lô ${batch.lotCode} không đủ hàng tại ${input.location === "DISPLAY" ? "kệ trưng bày" : "kho"}`);
  }
  if (batch.blockedQty > next) {
    throw new HttpError(422, "STK_BLOCKED_EXCEEDS_ON_HAND",
      `Lô ${batch.lotCode}: lượng cách ly (${batch.blockedQty}) không được vượt tồn thực tế (${next})`);
  }
  await tx.batch.update({
    where: { id: batch.id },
    data: { onHandQty: next, warehouseQuantity: warehouseNext, ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}) },
  });
  return tx.stockMovement.create({
    data: {
      batchId: batch.id,
      referenceType: input.referenceType,
      referenceId: BigInt(input.referenceId),
      quantityChange: change,
      balanceAfter: next,
      reason: input.reason ?? null,
      createdBy: input.userId ?? null,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    },
  });
}

/** Đổi lượng cách ly của lô, giữ `0 ≤ blocked ≤ onHand`. Không phát sinh thẻ kho. */
export async function adjustBlockedQty(tx: Tx, batchId: number, delta: number) {
  const batch = await findBatchById(tx, batchId);
  const next = batch.blockedQty + delta;
  if (next < 0 || next > batch.onHandQty) {
    throw new HttpError(422, "STK_BLOCKED_OUT_OF_RANGE", `Lô ${batch.lotCode}: lượng cách ly phải nằm trong khoảng 0 đến ${batch.onHandQty}`);
  }
  await tx.batch.update({ where: { id: batchId }, data: { blockedQty: next } });
}

/** Mã chứng từ gốc của các dòng thẻ kho (cột "Mã tham chiếu"). */
export async function referenceCodes(movements: { referenceType: string; referenceId: bigint }[]): Promise<Map<string, string>> {
  const ids = (types: string[]) => [...new Set(movements.filter((m) => types.includes(m.referenceType)).map((m) => Number(m.referenceId)))];
  const [pos, checks, disposals, orders, returns, transfers] = await Promise.all([
    prisma.purchaseOrder.findMany({ where: { id: { in: ids(["PURCHASE"]) } }, select: { id: true, poCode: true } }),
    prisma.inventoryCheck.findMany({ where: { id: { in: ids(["CHECK_ADJUST"]) } }, select: { id: true, checkCode: true } }),
    prisma.disposalRequest.findMany({ where: { id: { in: ids(["DISPOSAL", "TESTER", "SUPPLIER_RETURN"]) } }, select: { id: true, disposalCode: true } }),
    prisma.order.findMany({ where: { id: { in: ids(["SALE"]) } }, select: { id: true, orderCode: true } }),
    prisma.returnOrder.findMany({ where: { id: { in: ids(["RETURN"]) } }, select: { id: true, returnCode: true } }),
    prisma.transferNote.findMany({ where: { id: { in: ids(["TRANSFER"]) } }, select: { id: true, transferCode: true } }),
  ]);
  const map = new Map<string, string>();
  pos.forEach((x) => map.set(`PURCHASE:${x.id}`, x.poCode));
  checks.forEach((x) => map.set(`CHECK_ADJUST:${x.id}`, x.checkCode));
  disposals.forEach((x) => ["DISPOSAL", "TESTER", "SUPPLIER_RETURN"].forEach((t) => map.set(`${t}:${x.id}`, x.disposalCode)));
  orders.forEach((x) => map.set(`SALE:${x.id}`, x.orderCode));
  returns.forEach((x) => map.set(`RETURN:${x.id}`, x.returnCode));
  transfers.forEach((x) => map.set(`TRANSFER:${x.id}`, x.transferCode));
  return map;
}

const FALLBACK_PREFIX: Record<string, string> = {
  PURCHASE: "PN", CHECK_ADJUST: "CHK", DISPOSAL: "DISP", TESTER: "DISP", SUPPLIER_RETURN: "DISP", SALE: "HD", RETURN: "TH",
  TRANSFER: "DC",
};

/** Id các phiếu kiểm kê đang chạy (khóa còn hiệu lực): phiếu thật (không phải lịch) đang kiểm hoặc chờ duyệt. */
export async function activeCheckIds(db: Db = prisma): Promise<Set<number>> {
  const rows = await db.inventoryCheck.findMany({
    where: { recordType: { not: "SCHEDULE" }, status: { in: ["IN_PROGRESS", "WAITING_APPROVAL"] } },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}
export const referenceCodeOf = (codes: Map<string, string>, m: { referenceType: string; referenceId: bigint }) =>
  codes.get(`${m.referenceType}:${m.referenceId}`) ?? `${FALLBACK_PREFIX[m.referenceType] ?? "REF"}#${m.referenceId}`;

/** Sinh mã chứng từ `PREFIXyyyymmdd-nn` theo số chứng từ đã có trong ngày. */
export async function nextDailyCode(
  prefix: string, day: string, width: number, existing: (likePrefix: string) => Promise<string[]>,
): Promise<string> {
  const head = `${prefix}${day}-`;
  const codes = await existing(head);
  const max = codes.reduce((m, c) => Math.max(m, Number(c.slice(head.length)) || 0), 0);
  return `${head}${String(max + 1).padStart(width, "0")}`;
}
