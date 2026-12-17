import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, filterOf, keywordOf, notFound, num, numOrNull, ok, pageArgs, parseBody } from "../core/http";
import type { CtxUser, Route } from "../core/router";
import { compactDayVN, dateOnly, isoVN } from "../core/time";
import { adjustBlockedQty, applyStockChange, assertBatchNotLocked, nextDailyCode, type StockReferenceType, type Tx } from "./stock-lib";

const ISSUE_TYPES = ["DESTROY", "TESTER", "RETURN_TO_SUPPLIER"] as const;
const REASON_CODES = [
  "EXPIRED", "NEAR_EXPIRY", "DAMAGED", "RECALL",
  "RETURN_DEFECT", "RETURN_WRONG_PRODUCT", "RETURN_RECALL", "TESTER_USE",
] as const;
type IssueType = (typeof ISSUE_TYPES)[number];

const createSchema = z.object({
  issueType: z.enum(ISSUE_TYPES, { error: "Loại phiếu chỉ gồm xuất hủy, xuất tester hoặc trả nhà cung cấp" }),
  reasonCode: z.enum(REASON_CODES, { error: "Vui lòng chọn mã lý do" }),
  reason: z.string().trim().min(1, "Vui lòng nhập diễn giải lý do"),
  lines: z.array(z.object({
    batchId: z.number().int().positive(),
    quantity: z.number({ error: "Số lượng phải là số" }).int("Số lượng phải là số nguyên").min(1, "Số lượng phải lớn hơn 0"),
    itemReason: z.string().trim().max(255).optional(),
  })).min(1, "Chọn ít nhất một lô"),
});
const rejectSchema = z.object({ reason: z.string().trim().min(1, "Vui lòng nhập lý do từ chối") });

/** Loại phiếu → `reference_type` của thẻ kho. */
const MOVEMENT_TYPE: Record<IssueType, StockReferenceType> = { DESTROY: "DISPOSAL", TESTER: "TESTER", RETURN_TO_SUPPLIER: "SUPPLIER_RETURN" };

export const disposalInclude = {
  requester: { select: { fullName: true } },
  approver: { select: { fullName: true } },
  details: { include: { batch: { include: { product: true } } }, orderBy: { id: "asc" } },
  discontinueProducts: { select: { productId: true }, orderBy: { productId: "asc" } },
} satisfies Prisma.DisposalRequestInclude;
type DisposalRow = Prisma.DisposalRequestGetPayload<{ include: typeof disposalInclude }>;


/** `DisposalDetail` của FE. */
export function toDisposal(d: DisposalRow) {
  const lines = d.details.map((l) => ({
    id: l.id,
    batchId: l.batchId,
    productId: l.batch.productId,
    sku: l.batch.product.sku,
    productName: l.batch.product.productName,
    lotCode: l.batch.lotCode,
    expDate: dateOnly(l.batch.expDate),
    quantity: l.quantity,
    blockedAddedQty: l.blockedAddedQty,
    unitCost: numOrNull(l.unitCost),
    itemReason: l.itemReason,
  }));
  const ids = d.discontinueProducts.map((x) => x.productId);
  return {
    id: d.id,
    disposalCode: d.disposalCode,
    issueType: d.issueType as IssueType,
    reasonCode: d.reasonCode,
    status: d.status as "WAITING_APPROVAL" | "APPROVED" | "REJECTED",
    reason: d.reason,
    requestedBy: d.requestedBy,
    requestedByName: d.requester.fullName,
    createdAt: isoVN(d.createdAt),
    approvedBy: d.approvedBy,
    approvedByName: d.approver?.fullName ?? null,
    approvedAt: isoVN(d.approvedAt),
    rejectReason: d.rejectReason,
    lineCount: lines.length,
    totalQuantity: lines.reduce((n, l) => n + l.quantity, 0),
    totalCost: d.status === "APPROVED" ? lines.reduce((n, l) => n + l.quantity * (l.unitCost ?? 0), 0) : null,
    ...(ids.length ? { discontinueProductIds: ids } : {}),
    lines,
  };
}
const toHeader = (d: DisposalRow) => {
  const { lines: _l, ...header } = toDisposal(d);
  return header;
};

async function findDisposal(id: string, db: Tx | typeof prisma = prisma): Promise<DisposalRow> {
  const numeric = /^\d+$/.test(id) ? Number(id) : -1;
  const found = await db.disposalRequest.findFirst({ where: { OR: [{ id: numeric }, { disposalCode: id }] }, include: disposalInclude });
  if (!found) throw notFound("STK_DISPOSAL_NOT_FOUND", "Không tìm thấy phiếu xuất kho");
  return found;
}

function assertWaiting(d: { status: string }) {
  if (d.status !== "WAITING_APPROVAL") throw new HttpError(409, "STK_DISPOSAL_NOT_WAITING", "Phiếu không ở trạng thái chờ duyệt");
}

const nextCode = (now: Date) => nextDailyCode("DISP", compactDayVN(now), 2, async (head) =>
  (await prisma.disposalRequest.findMany({ where: { disposalCode: { startsWith: head } }, select: { disposalCode: true } })).map((d) => d.disposalCode));

/** Lượng đang nằm trong phiếu chờ duyệt khác trên cùng lô. */
async function pendingQty(tx: Tx, batchId: number) {
  const agg = await tx.disposalDetail.aggregate({ where: { batchId, disposal: { status: "WAITING_APPROVAL" } }, _sum: { quantity: true } });
  return agg._sum.quantity ?? 0;
}

/** Duyệt trong giao dịch: trừ tồn và cách ly, ghi thẻ kho, chụp giá vốn; ngừng KD sản phẩm đính kèm nếu đã hết tồn. */
export async function approveDisposalInTx(tx: Tx, disposalId: number, user: CtxUser, now: Date) {
  const disposal = await findDisposal(String(disposalId), tx);
  assertWaiting(disposal);
  for (const line of disposal.details) {
    const batch = await tx.batch.findUniqueOrThrow({ where: { id: line.batchId } });
    assertBatchNotLocked(batch);
    await tx.disposalDetail.update({ where: { id: line.id }, data: { unitCost: batch.costPrice } });
    await adjustBlockedQty(tx, batch.id, -line.quantity);
    await applyStockChange(tx, {
      batchId: batch.id, change: -line.quantity, referenceType: MOVEMENT_TYPE[disposal.issueType as IssueType],
      referenceId: disposal.id, reason: `${disposal.disposalCode}: ${disposal.reason}`, userId: user.id, createdAt: now,
    });
  }
  await tx.disposalRequest.update({ where: { id: disposal.id }, data: { status: "APPROVED", approvedBy: user.id, approvedAt: now } });
  const discontinue = await tx.disposalDiscontinueProduct.findMany({ where: { disposalId: disposal.id }, orderBy: { productId: "asc" } });
  for (const { productId: pid } of discontinue) {
    const stillWaiting = await tx.disposalDetail.count({ where: { batch: { productId: pid }, disposal: { status: "WAITING_APPROVAL" } } });
    const stock = await tx.batch.aggregate({ where: { productId: pid }, _sum: { onHandQty: true } });
    if (stillWaiting === 0 && (stock._sum.onHandQty ?? 0) === 0) {
      await tx.product.update({ where: { id: pid }, data: { status: "DISCONTINUED" } });
    }
  }
}

/**
 * Ngừng kinh doanh SP còn tồn: lập phiếu xuất hủy toàn bộ tồn còn lại, tự duyệt nếu người làm có
 * quyền `STOCK_DISPOSAL_APPROVE`; nếu không thì cách ly chờ Quản lý duyệt.
 */
export async function disposeProductStockForDeactivate(input: {
  productId: number; reasonCode: string; reason: string; canApprove: boolean; user: CtxUser; now: Date;
}): Promise<{ disposalId: number; disposalCode: string; disposalStatus: "WAITING_APPROVAL" | "APPROVED" }> {
  const { productId, reasonCode, reason, canApprove, user, now } = input;
  const disposalCode = await nextCode(now);
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId } });
    const activeBatches = await tx.batch.findMany({ where: { productId, onHandQty: { gt: 0 } }, orderBy: { id: "asc" } });
    activeBatches.forEach((b) => assertBatchNotLocked(b));
    const pending = await tx.disposalRequest.findMany({
      where: { status: "WAITING_APPROVAL", details: { some: { batch: { productId } } } },
      include: { details: { include: { batch: true } } },
      orderBy: { id: "asc" },
    });
    if (pending.some((d) => d.details.some((l) => l.batch.productId !== productId))) {
      throw new HttpError(409, "STK_BATCH_PENDING_DISPOSAL",
        "Sản phẩm có lô đang nằm trong phiếu xuất chờ duyệt chung với sản phẩm khác. Vui lòng xử lý phiếu xuất đó trước.");
    }

    if (canApprove) {
      let last: { id: number; code: string } | null = null;
      for (const p of pending) {
        await approveDisposalInTx(tx, p.id, user, now);
        last = { id: p.id, code: p.disposalCode };
      }
      const remaining = await tx.batch.findMany({ where: { productId, onHandQty: { gt: 0 } }, orderBy: { id: "asc" } });
      if (remaining.length > 0) {
        const created = await tx.disposalRequest.create({
          data: {
            disposalCode, issueType: "DESTROY", reasonCode, status: "APPROVED", reason, requestedBy: user.id, createdAt: now,
            approvedBy: user.id, approvedAt: now, discontinueProducts: { create: { productId } },
          },
        });
        for (const batch of remaining) {
          const qty = batch.onHandQty;
          await tx.disposalDetail.create({
            data: {
              disposalId: created.id, batchId: batch.id, quantity: qty, blockedAddedQty: Math.max(0, qty - batch.blockedQty),
              unitCost: batch.costPrice, itemReason: "Xuất hủy toàn bộ tồn để ngừng kinh doanh",
            },
          });
          if (batch.blockedQty > 0) await adjustBlockedQty(tx, batch.id, -batch.blockedQty);
          await applyStockChange(tx, {
            batchId: batch.id, change: -qty, referenceType: "DISPOSAL", referenceId: created.id,
            reason: `${disposalCode}: ${reason}`, userId: user.id, createdAt: now,
          });
        }
        last = { id: created.id, code: disposalCode };
      }
      await tx.product.update({ where: { id: productId }, data: { status: "DISCONTINUED" } });
      if (!last) throw new HttpError(422, "STK_INSUFFICIENT_STOCK", "Không tìm thấy lô tồn kho cần xuất hủy");
      await writeAudit(tx, user, {
        action: "APPROVE_DISPOSAL", module: "STOCK", entityType: "DISPOSAL", entityId: last.id,
        details: { after: { disposalCode: last.code, sku: product.sku, reasonCode } },
      });
      return { disposalId: last.id, disposalCode: last.code, disposalStatus: "APPROVED" as const };
    }

    // Chỉ có quyền lập phiếu (nhân viên kho): cách ly chờ Quản lý duyệt.
    for (const p of pending) {
      await tx.disposalDiscontinueProduct.upsert({
        where: { disposalId_productId: { disposalId: p.id, productId } },
        create: { disposalId: p.id, productId },
        update: {},
      });
    }
    const lines: { batchId: number; quantity: number; blockedAddedQty: number }[] = [];
    for (const batch of activeBatches) {
      const inPending = pending.flatMap((d) => d.details).filter((l) => l.batchId === batch.id).reduce((n, l) => n + l.quantity, 0);
      const qty = batch.onHandQty - inPending;
      if (qty <= 0) continue;
      const added = Math.max(0, qty - (batch.blockedQty - inPending));
      if (added > 0) await adjustBlockedQty(tx, batch.id, added);
      lines.push({ batchId: batch.id, quantity: qty, blockedAddedQty: added });
    }
    if (lines.length > 0) {
      const created = await tx.disposalRequest.create({
        data: {
          disposalCode, issueType: "DESTROY", reasonCode, status: "WAITING_APPROVAL", reason, requestedBy: user.id, createdAt: now,
          discontinueProducts: { create: { productId } },
          details: { create: lines.map((l) => ({ ...l, itemReason: "Cách ly chờ xuất hủy để ngừng kinh doanh" })) },
        },
      });
      await writeAudit(tx, user, {
        action: "CREATE_DISPOSAL", module: "STOCK", entityType: "DISPOSAL", entityId: created.id,
        details: { after: { disposalCode, sku: product.sku, reasonCode } },
      });
      return { disposalId: created.id, disposalCode, disposalStatus: "WAITING_APPROVAL" as const };
    }
    const target = pending[pending.length - 1];
    if (!target) throw new HttpError(422, "STK_INSUFFICIENT_STOCK", "Không tìm thấy lô tồn kho cần xuất hủy");
    return { disposalId: target.id, disposalCode: target.disposalCode, disposalStatus: "WAITING_APPROVAL" as const };
  });
}

export const disposalRoutes: Route[] = [
  {
    method: "GET",
    path: "/disposals",
    permission: "STOCK_DISPOSAL_VIEW",
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const issueType = filterOf(query, "issueType");
      const where: Prisma.DisposalRequestWhereInput = {
        ...(kw ? { OR: [{ disposalCode: { contains: kw, mode: "insensitive" } }, { reason: { contains: kw, mode: "insensitive" } }] } : {}),
        ...(status ? { status } : {}),
        ...(issueType ? { issueType } : {}),
      };
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.disposalRequest.findMany({ where, include: disposalInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }),
        prisma.disposalRequest.count({ where }),
      ]);
      return ok({ items: rows.map(toHeader), page, pageSize, totalItems }, "Lấy danh sách phiếu xuất kho thành công");
    },
  },
  {
    method: "GET",
    path: "/disposals/:id",
    permission: "STOCK_DISPOSAL_VIEW",
    handler: async ({ params }) => ok(toDisposal(await findDisposal(params.id)), "Lấy chi tiết phiếu xuất kho thành công"),
  },
  {
    // Lập phiếu: cách ly hàng ngay (luật 33), tồn thực tế chưa đổi.
    method: "POST",
    path: "/disposals",
    permission: "STOCK_DISPOSAL_CREATE",
    handler: async ({ body, now, user }) => {
      const input = parseBody(createSchema, body);
      const disposalCode = await nextCode(now);
      const id = await prisma.$transaction(async (tx) => {
        const seen = new Set<number>();
        const lines: Prisma.DisposalDetailCreateManyDisposalInput[] = [];
        for (const [index, entry] of input.lines.entries()) {
          if (seen.has(entry.batchId)) throw new HttpError(422, "STK_DUPLICATE_LOT", `Dòng ${index + 1}: lô bị chọn trùng trong phiếu`);
          seen.add(entry.batchId);
          const batch = await tx.batch.findUnique({ where: { id: entry.batchId }, include: { product: true } });
          if (!batch) throw new HttpError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
          assertBatchNotLocked(batch);
          if (!batch.product.isSellable && input.issueType === "RETURN_TO_SUPPLIER") {
            throw new HttpError(422, "STK_ISSUE_TYPE_NOT_ALLOWED",
              `SKU ${batch.product.sku} là hàng tester của hãng, chỉ xuất được bằng phiếu tester hoặc xuất hủy`);
          }
          const pending = await pendingQty(tx, batch.id);
          if (entry.quantity > batch.onHandQty - pending) {
            throw new HttpError(422, "STK_INSUFFICIENT_STOCK",
              `Lô ${batch.lotCode}: chỉ còn ${Math.max(0, batch.onHandQty - pending)} có thể xuất (tồn ${batch.onHandQty}, đang chờ duyệt ${pending})`);
          }
          const added = Math.max(0, entry.quantity - (batch.blockedQty - pending));
          if (added > 0) await adjustBlockedQty(tx, batch.id, added);
          lines.push({ batchId: batch.id, quantity: entry.quantity, blockedAddedQty: added, itemReason: entry.itemReason || null });
        }
        const created = await tx.disposalRequest.create({
          data: {
            disposalCode, issueType: input.issueType, reasonCode: input.reasonCode, status: "WAITING_APPROVAL",
            reason: input.reason, requestedBy: user.id, createdAt: now, details: { createMany: { data: lines } },
          },
        });
        return created.id;
      });
      return ok(toDisposal(await findDisposal(String(id))), "Đã lập phiếu, hàng được cách ly chờ quản lý duyệt", 201);
    },
  },
  {
    method: "POST",
    path: "/disposals/:id/approve",
    permission: "STOCK_DISPOSAL_APPROVE",
    handler: async ({ params, now, user }) => {
      const disposal = await findDisposal(params.id);
      await prisma.$transaction((tx) => approveDisposalInTx(tx, disposal.id, user, now));
      return ok(toDisposal(await findDisposal(String(disposal.id))), "Đã duyệt, tồn kho được trừ");
    },
  },
  {
    // Từ chối: trả lại phần đã cách ly thêm khi lập phiếu (luật 33).
    method: "POST",
    path: "/disposals/:id/reject",
    permission: "STOCK_DISPOSAL_APPROVE",
    handler: async ({ params, body, now, user }) => {
      const input = parseBody(rejectSchema, body);
      const disposal = await findDisposal(params.id);
      assertWaiting(disposal);
      await prisma.$transaction(async (tx) => {
        for (const line of disposal.details) {
          if (line.blockedAddedQty > 0) await adjustBlockedQty(tx, line.batchId, -line.blockedAddedQty);
        }
        await tx.disposalRequest.update({
          where: { id: disposal.id },
          data: { status: "REJECTED", rejectReason: input.reason, approvedBy: user.id, approvedAt: now },
        });
      });
      return ok(toDisposal(await findDisposal(String(disposal.id))), "Đã từ chối phiếu, phần cách ly được trả lại");
    },
  },
];

export { num };
