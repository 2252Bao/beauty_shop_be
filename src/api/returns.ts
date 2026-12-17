import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, num, ok, paginate, parseBody } from "../core/http";
import type { CtxUser, Route } from "../core/router";
import { dayVN, endOfDayVN, isoVN, startOfDayVN } from "../core/time";
import { calculateReturn, type Promotion as DomainPromotion, type StoredLine } from "../domain/pricing";
import { daysUntilExpiry } from "../domain/stock/batch";
import type { RefundMethod, ReturnItemInput } from "../types/pos";
import { recordPoints } from "./loyalty-lib";
import { activeCheckIds } from "./stock-lib";
import { canSeeAll, releaseStaleLocks } from "./orders";
import { buildUsageIndex, loadPromotions, toDomainPromotions } from "./promo-lib";
import {
  currentShiftOf, loadSnapshot, nextReturnCode, orderInclude, returnInclude, settlementAmount, summarizeShift, toOrderRecord, toReturnListItem,
  toReturnRecord, type OrderRecordView,
} from "./sales-lib";
import { adjustBlockedQty, applyStockChange, assertBatchNotLocked, type Tx } from "./stock-lib";

const quoteSchema = z.object({
  originalOrderId: z.number().int(),
  reason: z.enum(["DEFECTIVE", "CHANGE_OF_MIND"], { error: "Chọn lý do trả hàng" }),
  /** Báo giá theo hình thức hoàn để tính làm tròn tiền mặt. */
  refundMethod: z.enum(["CASH", "BANK_TRANSFER", "EXCHANGE"]).optional(),
  items: z.array(z.object({
    orderDetailId: z.number().int(),
    quantity: z.number().int().positive("Số lượng trả phải lớn hơn 0"),
    condition: z.enum(["INTACT", "DAMAGED_OR_OPENED"]),
  })).default([]),
});
const createSchema = quoteSchema.extend({
  note: z.string().trim().optional(),
  refundMethod: z.enum(["CASH", "BANK_TRANSFER", "EXCHANGE"]),
});
type QuoteInput = z.infer<typeof quoteSchema> & { refundMethod?: RefundMethod };
type Db = Tx | typeof prisma;

async function findOrderForReturn(db: Db, orderId: number) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: orderInclude });
  if (!order) throw new HttpError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy hóa đơn gốc");
  if (order.status !== "COMPLETED") throw new HttpError(422, "RET_ORDER_NOT_COMPLETED", "Chỉ trả hàng cho hóa đơn đã hoàn tất");
  return { row: order, view: toOrderRecord(order) };
}

/** Σ số lượng và tiền đã xử lý theo dòng gốc ở các phiếu trả trước (kể cả GIFT_CHARGE). */
async function returnHistory(db: Db, orderId: number) {
  const lines = await db.returnOrderDetail.findMany({ where: { returnOrder: { originalOrderId: orderId, status: "COMPLETED" } } });
  const history = new Map<number, { quantity: number; amount: number }>();
  for (const l of lines) {
    const key = Number(l.orderDetailId);
    const prev = history.get(key) ?? { quantity: 0, amount: 0 };
    history.set(key, { quantity: prev.quantity + l.quantity, amount: prev.amount + num(l.refundAmount) });
  }
  return history;
}

/** Thông tin cho màn tạo phiếu trả: số còn trả được, hạn đổi trả. */
async function describeReturnable(db: Db, order: OrderRecordView, now: Date) {
  const history = await returnHistory(db, order.id);
  const policy = await db.returnPolicy.findUnique({ where: { id: order.policyId } });
  const maxReturnDays = policy?.maxReturnDays ?? 7;
  const purchasedDay = (order.completedAt ?? order.createdAt).slice(0, 10);
  const days = daysUntilExpiry(dayVN(now), purchasedDay);
  return {
    order,
    maxReturnDays,
    daysSincePurchase: days,
    expired: days > maxReturnDays,
    lines: order.lines.map((l) => {
      const returned = history.get(l.id)?.quantity ?? 0;
      return { ...l, returnedQuantity: returned, returnableQuantity: l.quantity - returned };
    }),
    history,
  };
}

/** Kiểm luật đổi trả (14-23) rồi tính tiền bằng `domain/pricing/returns` (không tính lại khuyến mãi). */
async function evaluateReturn(db: Db, req: QuoteInput, shift: { id: number; openingCash: unknown } | null, now: Date) {
  const { view: order } = await findOrderForReturn(db, req.originalOrderId);
  const info = await describeReturnable(db, order, now);
  if (info.expired) {
    throw new HttpError(422, "RET_EXPIRED", `Đã quá thời hạn đổi trả ${info.maxReturnDays} ngày (mua cách đây ${info.daysSincePurchase} ngày)`);
  }
  if (req.items.length === 0) throw new HttpError(422, "RET_NO_ITEMS", "Chọn ít nhất một sản phẩm để trả");
  if (req.reason === "CHANGE_OF_MIND" && req.items.some((i) => i.condition === "DAMAGED_OR_OPENED")) {
    throw new HttpError(422, "RET_SEAL_BROKEN", "Khách đổi ý chỉ nhận hàng còn nguyên seal; hàng đã mở thì từ chối, không lập phiếu");
  }
  const ids = req.items.map((i) => i.orderDetailId);
  if (new Set(ids).size !== ids.length) throw new HttpError(422, "RET_DUPLICATE_LINE", "Mỗi dòng hàng chỉ chọn một lần");
  for (const item of req.items) {
    const line = info.lines.find((l) => l.id === item.orderDetailId);
    if (!line) throw new HttpError(404, "RET_LINE_NOT_FOUND", "Dòng hàng không thuộc hóa đơn gốc");
    if (item.quantity <= 0 || item.quantity > line.returnableQuantity) {
      throw new HttpError(422, "RET_QUANTITY_EXCEEDED", `${line.productName}: chỉ còn trả được tối đa ${line.returnableQuantity}`);
    }
  }

  const [snap, promotionsRaw, usage] = await Promise.all([loadSnapshot(db), loadPromotions(db), buildUsageIndex(db)]);
  const promotions = new Map<number, DomainPromotion>(toDomainPromotions(promotionsRaw, null, usage).map((p) => [p.id, p]));
  const stored: StoredLine[] = order.lines.map((l) => ({
    productId: l.productId, quantity: l.quantity, unitPrice: l.unitPrice, lineType: l.lineType, linePromotionId: l.linePromotionId,
    promoGroupNo: l.promoGroupNo, lineDiscount: l.lineDiscount, tierDiscount: l.tierDiscount, orderDiscount: l.orderDiscount,
    pointsDiscount: l.pointsDiscount, lineTotal: l.lineTotal, taxAmount: l.taxAmount, orderDetailId: l.id, batchId: l.batchId,
  }));
  let result;
  try {
    result = calculateReturn({
      // Điểm được tích trên số trước làm tròn, nên thu hồi điểm cũng tính trên số đó.
      order: { totalAmount: order.totalAmount - order.roundingAdjustment, pointsEarned: order.pointsEarned },
      lines: stored,
      history: info.history,
      items: req.items as ReturnItemInput[],
      reason: req.reason,
      promotions,
      products: snap.domainProducts,
    });
  } catch (e) {
    throw new HttpError(422, "RET_INVALID", e instanceof Error ? e.message : "Phiếu trả không hợp lệ");
  }

  // Đổi ý chỉ đổi hàng; hàng lỗi hoàn tiền hoặc đổi. Két thiếu tiền mặt thì hoàn chuyển khoản (luật 23).
  if (req.reason === "CHANGE_OF_MIND" && req.refundMethod && req.refundMethod !== "EXCHANGE") {
    throw new HttpError(422, "RET_REFUND_NOT_ALLOWED", "Khách đổi ý chỉ được đổi hàng, không hoàn tiền");
  }
  let refundMethod: RefundMethod = req.reason === "CHANGE_OF_MIND" ? "EXCHANGE" : (req.refundMethod ?? "CASH");
  let cashShortfall = false;
  if (refundMethod === "CASH" && shift && (await summarizeShift(db, shift)).expectedCash < settlementAmount(result.totalRefund, "CASH")) {
    refundMethod = "BANK_TRANSFER";
    cashShortfall = true;
  }
  // Chỉ hoàn tiền mặt mới làm tròn đến 1.000đ; hoàn chuyển khoản và đổi hàng giữ nguyên số tiền.
  const totalRefund = settlementAmount(result.totalRefund, refundMethod);
  const roundingAdjustment = totalRefund - result.totalRefund;
  const names = new Map(order.lines.map((l) => [l.id, l.productName]));
  return {
    order,
    quote: {
      lines: result.lines.map((l) => ({ ...l, productName: names.get(l.orderDetailId) ?? "" })),
      totalRefund,
      roundingAdjustment,
      pointsRevoked: result.pointsRevoked,
      messages: result.messages,
      refundMethod,
      cashShortfall,
    },
    refundMethod,
  };
}

/** Nhận hàng + hoàn tiền = một giao dịch. Port từ `mocks/handlers/returns.ts`. */
async function createReturn(input: z.infer<typeof createSchema>, user: CtxUser, now: Date): Promise<number> {
  return prisma.$transaction(async (tx) => {
    if (!(await tx.cashierShift.findFirst({ where: { cashierId: user.id, status: "OPEN" }, select: { id: true } }))) {
      throw new HttpError(409, "POS_SHIFT_NOT_OPEN", "Chưa mở ca làm việc, không thể lập phiếu đổi trả");
    }
    const shift = await currentShiftOf(tx, user.id);
    const { order, quote, refundMethod } = await evaluateReturn(tx, input, shift, now);
    const returnCode = await nextReturnCode(tx, now);
    const ret = await tx.returnOrder.create({
      data: {
        returnCode, originalOrderId: order.id, shiftId: shift.id, processedBy: user.id, policyId: order.policyId,
        returnReason: input.reason, returnNote: input.note || null, totalRefundAmount: quote.totalRefund,
        roundingAdjustment: quote.roundingAdjustment, refundMethod,
        pointsRevoked: quote.pointsRevoked, status: "COMPLETED", createdAt: now,
        exchangeCreditAmount: refundMethod === "EXCHANGE" ? quote.totalRefund : 0, inventoryRestockedAt: now,
      },
    });
    const conditionOf = new Map(input.items.map((i) => [i.orderDetailId, i.condition]));
    const active = await activeCheckIds(tx);
    for (const l of quote.lines) {
      const source = order.lines.find((x) => x.id === l.orderDetailId);
      if (!source) continue;
      if (l.kind === "RETURN") {
        // Hàng trả nhập vào KHO: cộng tồn lô gốc kèm thẻ kho; hàng lỗi/đã mở cộng cả blocked_qty (luật 14).
        const batch = await releaseStaleLocks(tx, source.batchId, active);
        assertBatchNotLocked(batch, "WAREHOUSE");
        await applyStockChange(tx, {
          batchId: batch.id, change: l.quantity, location: "WAREHOUSE", referenceType: "RETURN", referenceId: ret.id,
          reason: `Nhận hàng trả ${returnCode}`, userId: user.id, createdAt: now,
        });
        if (l.toBlocked) await adjustBlockedQty(tx, batch.id, l.quantity);
      }
      await tx.returnOrderDetail.create({
        data: {
          returnId: ret.id, orderDetailId: BigInt(source.id), batchId: source.batchId, quantity: l.quantity, lineKind: l.kind,
          refundAmount: l.refundAmount, unitCost: source.costPrice,
          itemCondition: l.kind === "RETURN" ? (conditionOf.get(source.id) ?? "INTACT") : "INTACT",
        },
      });
    }
    // Thu hồi điểm theo tỷ lệ tiền hoàn, trừ tổng chi tiêu, không hạ hạng (luật 21).
    if (order.customerId !== null && quote.totalRefund > 0) {
      const customer = await tx.customer.findUnique({ where: { id: order.customerId } });
      if (customer) {
        const revoke = Math.min(customer.rewardPoints, quote.pointsRevoked);
        if (revoke > 0) await recordPoints(tx, customer.id, { actionType: "REVOKE", pointsChanged: -revoke, orderId: order.id, returnId: ret.id });
        await tx.customer.update({
          where: { id: customer.id },
          // Chi tiêu được cộng theo số trước làm tròn, nên trừ lại cũng theo số đó.
          data: { totalSpent: Math.max(0, num(customer.totalSpent) - (quote.totalRefund - quote.roundingAdjustment)) },
        });
        await tx.returnOrder.update({ where: { id: ret.id }, data: { customerSpendReversedAt: now } });
      }
    }
    return ret.id;
  }, { timeout: 30_000 });
}

export const returnRoutes: Route[] = [
  {
    method: "GET",
    path: "/orders/:id/returnable",
    permission: "POS_RETURN",
    handler: async ({ params, now }) => {
      const { view } = await findOrderForReturn(prisma, Number(params.id) || -1);
      const { history: _h, ...info } = await describeReturnable(prisma, view, now);
      return ok(info, "Lấy dòng hàng có thể trả thành công");
    },
  },
  {
    method: "POST",
    path: "/returns/quote",
    permission: "POS_RETURN",
    handler: async ({ body, user, now }) => {
      const input = parseBody(quoteSchema, body);
      const shift = await prisma.cashierShift.findFirst({ where: { cashierId: user.id, status: "OPEN" } });
      return ok((await evaluateReturn(prisma, input, shift, now)).quote, "Tính tiền trả hàng thành công");
    },
  },
  {
    method: "POST",
    path: "/returns",
    permission: "POS_RETURN",
    handler: async ({ body, user, now }) => {
      const input = parseBody(createSchema, body);
      const id = await createReturn(input, user, now);
      const row = await prisma.returnOrder.findUniqueOrThrow({ where: { id }, include: returnInclude });
      return ok(toReturnRecord(row), "Đã lập phiếu trả hàng", 201);
    },
  },
  {
    method: "GET",
    path: "/returns",
    permission: "POS_VIEW",
    handler: async ({ query, user, permissions }) => {
      const kw = keywordOf(query);
      const reason = filterOf(query, "reason");
      const from = filterOf(query, "fromDate");
      const to = filterOf(query, "toDate");
      const where: Prisma.ReturnOrderWhereInput = {
        ...(canSeeAll(permissions) ? {} : { processedBy: user.id }),
        ...(reason ? { returnReason: reason } : {}),
        ...(from || to ? { createdAt: { ...(from ? { gte: startOfDayVN(from) } : {}), ...(to ? { lte: endOfDayVN(to) } : {}) } } : {}),
        ...(kw ? {
          OR: [
            { returnCode: { contains: kw, mode: "insensitive" } },
            { originalOrder: { orderCode: { contains: kw, mode: "insensitive" } } },
          ],
        } : {}),
      };
      const rows = await prisma.returnOrder.findMany({ where, include: returnInclude, orderBy: { createdAt: "desc" } });
      return ok(paginate(rows.map(toReturnListItem), query, 10), "Lấy danh sách phiếu trả thành công");
    },
  },
  {
    method: "GET",
    path: "/returns/:id",
    permission: "POS_VIEW",
    handler: async ({ params, user, permissions }) => {
      const ret = await prisma.returnOrder.findUnique({ where: { id: /^\d+$/.test(params.id) ? Number(params.id) : -1 }, include: returnInclude });
      if (!ret) throw notFound("RET_NOT_FOUND", "Không tìm thấy phiếu trả");
      if (!canSeeAll(permissions) && ret.processedBy !== user.id) {
        throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn chỉ được xem phiếu trả do mình lập");
      }
      return ok(toReturnRecord(ret), "Lấy chi tiết phiếu trả thành công");
    },
  },
];

export { isoVN };
