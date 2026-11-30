import type { Batch, Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { HttpError, num } from "../core/http";
import { dateOnly, isoVN } from "../core/time";

export type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export type StockReferenceType = "PURCHASE" | "SALE" | "RETURN" | "CHECK_ADJUST" | "DISPOSAL" | "TESTER" | "SUPPLIER_RETURN";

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
    blockedQty: b.blockedQty,
    lockedByCheckId: b.lockedByCheckId,
    createdAt: isoVN(b.createdAt),
  };
}

export async function findBatchById(db: Db, batchId: number): Promise<Batch> {
  const batch = await db.batch.findUnique({ where: { id: batchId } });
  if (!batch) throw new HttpError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
  return batch;
}

/** Lô đang khóa kiểm kho thì không nhập/xuất/bán thêm. */
export function assertBatchNotLocked(batch: Pick<Batch, "lockedByCheckId" | "lotCode">) {
  if (batch.lockedByCheckId) throw new HttpError(409, "STK_BATCH_LOCKED", `Lô ${batch.lotCode} đang bị khóa để kiểm kho`);
}

export interface StockChange {
  batchId: number;
  /** Có dấu: nhập/trả (+), bán/hủy (−), kiểm kho (±). Khác 0. */
  change: number;
  referenceType: StockReferenceType;
  referenceId: number;
  reason?: string | null;
  userId?: number | null;
  /** Đổi giá vốn lô cùng lúc (nhập thêm vào lô đã có — bình quân gia quyền). */
  costPrice?: number;
  createdAt?: Date;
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
  const next = batch.onHandQty + change;
  if (next < 0) {
    throw new HttpError(422, "STK_INSUFFICIENT_STOCK", `Lô ${batch.lotCode} không đủ tồn (còn ${batch.onHandQty})`);
  }
  if (batch.blockedQty > next) {
    throw new HttpError(422, "STK_BLOCKED_EXCEEDS_ON_HAND",
      `Lô ${batch.lotCode}: lượng cách ly (${batch.blockedQty}) không được vượt tồn thực tế (${next})`);
  }
  await tx.batch.update({
    where: { id: batch.id },
    data: { onHandQty: next, ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}) },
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
  const [pos, checks, disposals, orders, returns] = await Promise.all([
    prisma.purchaseOrder.findMany({ where: { id: { in: ids(["PURCHASE"]) } }, select: { id: true, poCode: true } }),
    prisma.inventoryCheck.findMany({ where: { id: { in: ids(["CHECK_ADJUST"]) } }, select: { id: true, checkCode: true } }),
    prisma.disposalRequest.findMany({ where: { id: { in: ids(["DISPOSAL", "TESTER", "SUPPLIER_RETURN"]) } }, select: { id: true, disposalCode: true } }),
    prisma.order.findMany({ where: { id: { in: ids(["SALE"]) } }, select: { id: true, orderCode: true } }),
    prisma.returnOrder.findMany({ where: { id: { in: ids(["RETURN"]) } }, select: { id: true, returnCode: true } }),
  ]);
  const map = new Map<string, string>();
  pos.forEach((x) => map.set(`PURCHASE:${x.id}`, x.poCode));
  checks.forEach((x) => map.set(`CHECK_ADJUST:${x.id}`, x.checkCode));
  disposals.forEach((x) => ["DISPOSAL", "TESTER", "SUPPLIER_RETURN"].forEach((t) => map.set(`${t}:${x.id}`, x.disposalCode)));
  orders.forEach((x) => map.set(`SALE:${x.id}`, x.orderCode));
  returns.forEach((x) => map.set(`RETURN:${x.id}`, x.returnCode));
  return map;
}

const FALLBACK_PREFIX: Record<string, string> = {
  PURCHASE: "PN", CHECK_ADJUST: "CHK", DISPOSAL: "DISP", TESTER: "DISP", SUPPLIER_RETURN: "DISP", SALE: "HD", RETURN: "TH",
};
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
