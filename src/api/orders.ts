import { Prisma as PrismaNS, type Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, filterOf, keywordOf, notFound, num, ok, paginate, parseBody } from "../core/http";
import { loadCtxUser, type CtxUser, type Route } from "../core/router";
import { dayVN, endOfDayVN, startOfDayVN } from "../core/time";
import { splitByBatches } from "../domain/pricing";
import type { CartInput } from "../types/pos";
import { defaultPolicy, recordPoints, tierForSpend, tierRank } from "./loyalty-lib";
import {
  currentShiftOf, exchangeCreditOf, isPosSellable, loadCustomer, loadProducts, loadSaleBatches, loadSnapshot, locationTotals, nearExpiryOf,
  nextOrderCode, orderInclude, priceCart, returnInclude, sellableBatches, sellableTotal, settlementAmount, toOrderListItem, toOrderRecord,
  toReturnListItem, voucherRejection, type SnapshotBatch,
} from "./sales-lib";
import {
  activeCheckIds, applyStockChange, assertBatchNotLocked, displayQtyOf, locationOf, locationSellableQty, warehouseChangeOf,
  type StockLocation, type Tx,
} from "./stock-lib";
import { assertSepayWebhookKey, sepayWebhookSchema, transferPaymentOf } from "./payment-lib";

const cartSchema = z.object({
  items: z.array(z.object({
    productId: z.number().int(),
    quantity: z.number().int().positive("Số lượng phải lớn hơn 0"),
    batchId: z.number().int().nullish(),
    /** true = lấy trên kệ, false = lấy trong kho, bỏ trống = cả hai (kho trước). */
    takeFromDisplay: z.boolean().optional(),
  })).default([]),
  customerId: z.number().int().nullable().default(null),
  voucherCode: z.string().trim().nullable().default(null),
  pointsRequested: z.number().int().min(0).default(0),
  exchangeReturnId: z.number().int().nullish(),
});
const completeSchema = cartSchema.extend({
  paymentMethod: z.enum(["CASH", "BANK_TRANSFER", "CARD"], { error: "Chọn phương thức thanh toán" }),
  amountReceived: z.number().min(0).nullish(),
  draftId: z.number().int().nullish(),
});
const draftSchema = cartSchema.extend({
  amountReceived: z.number().min(0).nullish(),
  draftId: z.number().int().nullish(),
});
type CompleteInput = z.infer<typeof completeSchema>;
type DraftInput = z.infer<typeof draftSchema>;
interface CompletePaymentOptions {
  pendingOrderId: number;
  paidAmount: number;
  transactionId: string;
}

/** Thu ngân chỉ thấy chứng từ của mình; có quyền xác nhận bàn giao thì thấy tất cả. */
export const canSeeAll = (permissions: string[]) => permissions.includes("POS_SHIFT_HANDOVER_CONFIRM");

function assertCartPermissions(cart: CartInput, permissions: string[]) {
  if (cart.voucherCode && !permissions.includes("PROMOTION_APPLY_VOUCHER")) {
    throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn không có quyền áp mã voucher");
  }
  if (cart.pointsRequested > 0 && !permissions.includes("LOYALTY_REDEEM")) {
    throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn không có quyền dùng điểm thưởng");
  }
}

async function findOrder(id: string, db: Tx | typeof prisma = prisma) {
  const order = await db.order.findUnique({ where: { id: /^\d+$/.test(id) ? Number(id) : -1 }, include: orderInclude });
  if (!order) throw notFound("POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
  return order;
}

/**
 * Nơi lấy hàng của một lô khi bán. Thu ngân chọn kệ/kho thì theo đó; không chọn thì lấy cả hai (kho trước),
 * trừ khi một nơi đang khóa kiểm kê thì chỉ lấy nơi còn lại. Giống `mocks/sales-complete.ts`.
 */
function saleLocationOf(takeFromDisplay: boolean | undefined, batch: { lockedByCheckId: number | null; displayLockedByCheckId: number | null }): StockLocation {
  if (takeFromDisplay !== undefined) return takeFromDisplay ? "DISPLAY" : "WAREHOUSE";
  if (batch.lockedByCheckId) return "DISPLAY";
  if (batch.displayLockedByCheckId) return "WAREHOUSE";
  return "MIXED";
}

/** Bỏ khóa kiểm kê còn sót của phiếu đã xong/hủy trên lô (để không chặn bán nhầm). */
export async function releaseStaleLocks(tx: Tx, batchId: number, active: Set<number>) {
  const batch = await tx.batch.findUniqueOrThrow({ where: { id: batchId } });
  const staleWarehouse = batch.lockedByCheckId !== null && !active.has(batch.lockedByCheckId);
  const staleDisplay = batch.displayLockedByCheckId !== null && !active.has(batch.displayLockedByCheckId);
  if (!staleWarehouse && !staleDisplay) return batch;
  return tx.batch.update({
    where: { id: batchId },
    data: { ...(staleWarehouse ? { lockedByCheckId: null } : {}), ...(staleDisplay ? { displayLockedByCheckId: null } : {}) },
  });
}

/** Hoàn tất đơn = một giao dịch (luật 40). Port từ `mocks/sales-complete.ts`. */
export async function completeSale(input: CompleteInput, user: CtxUser, now: Date, payment?: CompletePaymentOptions): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const shift = await currentShiftOf(tx, user.id);
    const draft = payment
      ? await tx.order.findUnique({ where: { id: payment.pendingOrderId } })
      : input.draftId ? await tx.order.findUnique({ where: { id: input.draftId } }) : null;
    if (payment && (!draft || draft.status !== "PENDING_PAYMENT" || draft.cashierId !== user.id || draft.paymentMethod !== "BANK_TRANSFER")) {
      throw new HttpError(409, "POS_PAYMENT_NOT_PENDING", "Đơn không còn ở trạng thái chờ thanh toán");
    }
    if (input.draftId && (!draft || draft.status !== "DRAFT" || draft.cashierId !== user.id)) {
      throw new HttpError(409, "POS_DRAFT_NOT_FOUND", "Đơn nháp không còn tồn tại hoặc đã được xử lý");
    }
    if (input.items.length === 0) throw new HttpError(422, "POS_CART_EMPTY", "Giỏ hàng chưa có sản phẩm");

    const credit = await exchangeCreditOf(tx, input.exchangeReturnId);
    const snap = await loadSnapshot(tx);
    const customer = await loadCustomer(tx, input.customerId);
    const { quote, pricing, allocations, overrides } = priceCart(snap, customer, input, now, { exchangeCreditAmount: credit });
    if (quote.issues.length > 0) throw new HttpError(422, "POS_INSUFFICIENT_STOCK", quote.issues[0].message);
    const rejection = voucherRejection(input, quote);
    if (rejection) throw new HttpError(422, "PROM_VOUCHER_INVALID", rejection);
    if (quote.amountDue < 0) {
      throw new HttpError(422, "RET_EXCHANGE_BELOW_CREDIT", "Đơn đổi hàng phải có giá trị lớn hơn hoặc bằng giá trị hàng trả, hãy chọn thêm hàng");
    }
    if (input.pointsRequested > 0 && quote.pointsUsed < Math.floor(input.pointsRequested)) {
      throw new HttpError(422, "POS_POINTS_EXCEED_LIMIT", "Số điểm dùng vượt mức tối đa cho phép của đơn");
    }
    // Chỉ tiền mặt làm tròn đến 1.000đ, trên số còn phải thu sau khi trừ tín dụng đổi hàng. Giá từng dòng giữ nguyên.
    const due = settlementAmount(quote.amountDue, input.paymentMethod);
    const roundingAdjustment = due - quote.amountDue;
    if (payment && (Math.abs(payment.paidAmount - due) > 0.01 || Math.abs(num(draft?.totalAmount) - num(draft?.exchangeCreditAmount) - due) > 0.01)) {
      throw new HttpError(422, "POS_PAYMENT_AMOUNT_MISMATCH", "Số tiền nhận không khớp đơn hoặc đơn đã thay đổi sau khi tạo QR");
    }
    let received: number | null = null;
    let change: number | null = null;
    if (input.paymentMethod === "CASH") {
      received = input.amountReceived ?? 0;
      if (received < due) throw new HttpError(422, "POS_CASH_INSUFFICIENT", "Khách đưa thiếu tiền, không thể hoàn tất đơn");
      change = received - due;
    }

    const policy = await defaultPolicy(tx);
    const orderCode = draft?.orderCode ?? await nextOrderCode(tx, now);
    const header = {
      orderCode, shiftId: shift.id, cashierId: user.id, customerId: customer?.id ?? null, policyId: policy.id,
      orderPromotionId: pricing.orderPromotionId, subtotalAmount: pricing.subtotalAmount, lineDiscountAmount: pricing.lineDiscountAmount,
      tierDiscountAmount: pricing.tierDiscountAmount, orderDiscountAmount: pricing.orderDiscountAmount, pointsUsed: pricing.pointsUsed,
      pointsDiscountAmount: pricing.pointsDiscountAmount, discountAmount: pricing.discountAmount, taxAmount: pricing.taxAmount,
      // totalAmount = số khách thực trả (đã làm tròn); doanh thu/điểm dùng totalAmount - roundingAdjustment.
      totalAmount: pricing.totalAmount + roundingAdjustment, roundingAdjustment,
      exchangeReturnId: input.exchangeReturnId ?? null, exchangeCreditAmount: credit,
      paymentMethod: input.paymentMethod, amountReceived: received, changeDue: change, status: "COMPLETED", completedAt: now,
      ...(payment ? {
        paymentProvider: "SEPAY",
        paymentTransactionId: payment.transactionId,
        paymentStatus: "PAID",
      } : {}),
    };
    const order = draft
      ? await tx.order.update({ where: { id: draft.id }, data: { ...header, draftCart: PrismaNS.DbNull } })
      : await tx.order.create({ data: { ...header, createdAt: now } });

    const productById = new Map(snap.products.map((p) => [p.id, p]));
    const takeFromDisplayOf = new Map<number, boolean | undefined>();
    for (const item of input.items) {
      if (!takeFromDisplayOf.has(item.productId) || takeFromDisplayOf.get(item.productId) === undefined) {
        takeFromDisplayOf.set(item.productId, item.takeFromDisplay);
      }
    }
    const active = await activeCheckIds(tx);
    for (const [i, line] of pricing.lines.entries()) {
      const product = productById.get(line.productId);
      if (!product) continue;
      const parts = splitByBatches(line, allocations[i].map((a) => ({ batchId: a.batchId, quantity: a.quantity })));
      for (const part of parts) {
        const batch = await releaseStaleLocks(tx, part.batchId, active);
        const location = saleLocationOf(takeFromDisplayOf.get(line.productId), batch);
        assertBatchNotLocked(batch, location);
        const loc = locationOf(batch);
        const warehouseBefore = loc.warehouseQty;
        const displayBefore = displayQtyOf(loc);
        const warehouseTakenQty = -warehouseChangeOf(loc, -part.quantity, location);
        await applyStockChange(tx, {
          batchId: batch.id, change: -part.quantity, location, referenceType: "SALE", referenceId: order.id,
          reason: line.lineType === "GIFT" ? `Bán hàng ${orderCode} (quà tặng)` : `Bán hàng ${orderCode}`, userId: user.id, createdAt: now,
        });
        await tx.orderDetail.create({
          data: {
            orderId: order.id, productId: part.productId, batchId: batch.id, quantity: part.quantity, unitPrice: part.unitPrice,
            costPrice: batch.costPrice, taxRate: product.taxRate, taxAmount: part.taxAmount, lineType: part.lineType,
            linePromotionId: part.linePromotionId, promoGroupNo: part.promoGroupNo, lineDiscount: part.lineDiscount,
            tierDiscount: part.tierDiscount, orderDiscount: part.orderDiscount, pointsDiscount: part.pointsDiscount, lineTotal: part.lineTotal,
            sourceLocation: location, warehouseBefore, displayBefore, warehouseTakenQty,
          },
        });
      }
    }

    // Điểm, chi tiêu, hạng (luật 42-45). Hạng chỉ tăng khi bán.
    if (customer && customer.status === "ACTIVE") {
      if (pricing.pointsUsed > 0) {
        await recordPoints(tx, customer.id, { actionType: "REDEEM", pointsChanged: -pricing.pointsUsed, orderId: order.id });
      }
      // Đơn đổi hàng tích điểm theo số tiền khách thực nộp
      const earned = Math.floor((pricing.totalAmount - credit) / snap.settings.earnAmount);
      if (earned > 0) await recordPoints(tx, customer.id, { actionType: "EARN", pointsChanged: earned, orderId: order.id });
      const row = await tx.customer.findUniqueOrThrow({ where: { id: customer.id }, include: { tier: true } });
      const spent = num(row.totalSpent) + pricing.totalAmount;
      const nextTier = await tierForSpend(tx, spent);
      const upgrade = tierRank(nextTier.tierCode) > tierRank(row.tier.tierCode);
      await tx.customer.update({ where: { id: row.id }, data: { totalSpent: spent, ...(upgrade ? { tierId: nextTier.id } : {}) } });
      if (upgrade) {
        await writeAudit(tx, null, {
          action: "TIER_UPGRADE", module: "CUSTOMER", entityType: "CUSTOMER", entityId: row.id,
          details: { note: `${row.customerCode} lên hạng nhờ đơn ${orderCode}`, before: { tier: row.tier.tierCode }, after: { tier: nextTier.tierCode, totalSpent: spent } },
        });
      }
    }

    for (const o of overrides) {
      await writeAudit(tx, user, {
        action: "OVERRIDE_FEFO", module: "POS", entityType: "ORDER", entityId: order.id,
        details: {
          note: `${productById.get(o.productId)?.productName ?? `SP #${o.productId}`} bán từ lô ${o.lotCode} thay vì lô FEFO đầu tiên`,
          after: { orderCode, lotCode: o.lotCode },
        },
      });
    }
    return order.id;
  }, { timeout: 30_000 });
}

export async function startBankTransfer(input: CompleteInput, user: CtxUser, now: Date): Promise<number> {
  const shift = await currentShiftOf(prisma, user.id);
  const draft = input.draftId ? await prisma.order.findUnique({ where: { id: input.draftId } }) : null;
  if (input.draftId && (!draft || draft.status !== "DRAFT" || draft.cashierId !== user.id)) {
    throw new HttpError(409, "POS_DRAFT_NOT_FOUND", "Đơn nháp không còn tồn tại hoặc đã được xử lý");
  }
  if (input.items.length === 0) throw new HttpError(422, "POS_CART_EMPTY", "Giỏ hàng chưa có sản phẩm");
  const credit = await exchangeCreditOf(prisma, input.exchangeReturnId);
  const snap = await loadSnapshot();
  const customer = await loadCustomer(prisma, input.customerId);
  const { quote, pricing } = priceCart(snap, customer, input, now, { exchangeCreditAmount: credit });
  if (quote.issues.length > 0) throw new HttpError(422, "POS_INSUFFICIENT_STOCK", quote.issues[0].message);
  const rejection = voucherRejection(input, quote);
  if (rejection) throw new HttpError(422, "PROM_VOUCHER_INVALID", rejection);
  if (quote.amountDue <= 0) {
    return completeSale(input, user, now);
  }
  const orderCode = draft?.orderCode ?? await nextOrderCode(prisma, now);
  const payment = transferPaymentOf(orderCode, quote.amountDue);
  const policy = await defaultPolicy();
  const cart = {
    items: input.items.map((i) => ({
      productId: i.productId, quantity: i.quantity, batchId: i.batchId ?? null,
      ...(i.takeFromDisplay !== undefined ? { takeFromDisplay: i.takeFromDisplay } : {}),
    })),
    customerId: input.customerId,
    voucherCode: input.voucherCode,
    pointsRequested: input.pointsRequested,
    exchangeReturnId: input.exchangeReturnId ?? null,
  };
  const data = {
    orderCode, shiftId: shift.id, cashierId: user.id, customerId: customer?.id ?? null, policyId: policy.id,
    orderPromotionId: pricing.orderPromotionId, subtotalAmount: pricing.subtotalAmount, lineDiscountAmount: pricing.lineDiscountAmount,
    tierDiscountAmount: pricing.tierDiscountAmount, orderDiscountAmount: pricing.orderDiscountAmount, pointsUsed: pricing.pointsUsed,
    pointsDiscountAmount: pricing.pointsDiscountAmount, discountAmount: pricing.discountAmount, taxAmount: pricing.taxAmount,
    totalAmount: pricing.totalAmount, exchangeReturnId: input.exchangeReturnId ?? null, exchangeCreditAmount: credit,
    paymentMethod: "BANK_TRANSFER", paymentProvider: payment.provider, paymentCode: payment.code, paymentStatus: "PENDING",
    status: "PENDING_PAYMENT", draftCart: cart as unknown as Prisma.InputJsonValue,
  };
  const order = draft
    ? await prisma.order.update({ where: { id: draft.id }, data })
    : await prisma.order.create({ data: { ...data, createdAt: now } });
  return order.id;
}

async function handleSepayWebhook(body: unknown, authorization: string | undefined, now: Date) {
  assertSepayWebhookKey(authorization);
  const parsed = sepayWebhookSchema.parse(body);
  if (parsed.transferType.toLowerCase() !== "in") return { ignored: true, reason: "NOT_INCOMING" };
  const processed = await prisma.order.findUnique({ where: { paymentTransactionId: parsed.id } });
  if (processed) return { ignored: true, reason: "ALREADY_PROCESSED", orderId: processed.id };
  const text = [parsed.code, parsed.content, parsed.referenceCode].filter(Boolean).join(" ").toUpperCase();
  const paymentCode = text.match(/BSHD\d{12}/)?.[0];
  if (!paymentCode) return { ignored: true, reason: "NO_PAYMENT_CODE" };
  const order = await prisma.order.findUnique({ where: { paymentCode } });
  if (!order || order.status !== "PENDING_PAYMENT") return { ignored: true, reason: "ORDER_NOT_PENDING" };
  const expectedAmount = num(order.totalAmount) - num(order.exchangeCreditAmount);
  if (Math.abs(parsed.transferAmount - expectedAmount) > 0.01) {
    await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "AMOUNT_MISMATCH" } });
    return { ignored: true, reason: "AMOUNT_MISMATCH", expectedAmount, receivedAmount: parsed.transferAmount, orderId: order.id };
  }
  const cashier = await loadCtxUser(order.cashierId);
  if (!cashier || cashier.status !== "ACTIVE") throw new HttpError(409, "POS_PAYMENT_CASHIER_INACTIVE", "Thu ngân lập đơn không còn hoạt động");
  const cart = order.draftCart as unknown as CompleteInput | null;
  if (!cart) throw new HttpError(409, "POS_PAYMENT_CART_MISSING", "Không còn dữ liệu giỏ hàng chờ thanh toán");
  const id = await completeSale(
    { ...cart, paymentMethod: "BANK_TRANSFER", draftId: null },
    cashier,
    now,
    { pendingOrderId: order.id, paidAmount: parsed.transferAmount, transactionId: parsed.id },
  );
  return { ignored: false, orderId: id, transactionId: parsed.id };
}

/** Lưu hoặc cập nhật đơn nháp (chưa trừ tồn). */
export async function saveDraft(input: DraftInput, user: CtxUser, now: Date) {
  const shift = await currentShiftOf(prisma, user.id);
  if (input.items.length === 0) throw new HttpError(422, "POS_CART_EMPTY", "Giỏ hàng chưa có sản phẩm để lưu nháp");
  const credit = await exchangeCreditOf(prisma, input.exchangeReturnId);
  const snap = await loadSnapshot();
  const customer = await loadCustomer(prisma, input.customerId);
  const { quote } = priceCart(snap, customer, input, now, { exchangeCreditAmount: credit });
  const existing = input.draftId ? await prisma.order.findFirst({ where: { id: input.draftId, status: "DRAFT" } }) : null;
  if (input.draftId && !existing) throw new HttpError(409, "POS_DRAFT_NOT_FOUND", "Đơn nháp không còn tồn tại hoặc đã được xử lý");
  const cart = {
    items: input.items.map((i) => ({
      productId: i.productId, quantity: i.quantity, batchId: i.batchId ?? null,
      ...(i.takeFromDisplay !== undefined ? { takeFromDisplay: i.takeFromDisplay } : {}),
    })),
    customerId: input.customerId,
    voucherCode: input.voucherCode,
    pointsRequested: input.pointsRequested,
    exchangeReturnId: input.exchangeReturnId ?? null,
    amountReceived: input.amountReceived ?? null,
  };
  const policy = await defaultPolicy();
  const data = {
    shiftId: shift.id, cashierId: user.id, customerId: customer?.id ?? null, policyId: policy.id,
    orderPromotionId: quote.orderPromotionId, subtotalAmount: quote.subtotalAmount, lineDiscountAmount: quote.lineDiscountAmount,
    tierDiscountAmount: quote.tierDiscountAmount, orderDiscountAmount: quote.orderDiscountAmount, pointsUsed: quote.pointsUsed,
    pointsDiscountAmount: quote.pointsDiscountAmount, discountAmount: quote.discountAmount, taxAmount: quote.taxAmount,
    totalAmount: quote.totalAmount, exchangeReturnId: cart.exchangeReturnId, exchangeCreditAmount: credit, status: "DRAFT",
    draftCart: cart as unknown as Prisma.InputJsonValue,
  };
  const saved = existing
    ? await prisma.order.update({ where: { id: existing.id }, data })
    : await prisma.order.create({ data: { ...data, orderCode: await nextOrderCode(prisma, now), createdAt: now } });
  return { id: saved.id, existed: Boolean(existing) };
}

export const orderRoutes: Route[] = [
  {
    method: "GET",
    path: "/pos/products",
    permission: "POS_CHECKOUT",
    handler: async ({ query, now }) => {
      const kw = keywordOf(query);
      const code = (query.get("code") ?? "").trim().toLowerCase();
      const categoryCode = (query.get("categoryCode") ?? query.get("category") ?? "").trim();
      const brandCode = (query.get("brandCode") ?? query.get("brand") ?? "").trim();
      const nearParam = query.get("nearExpiry");
      const nearOnly = nearParam === "true" || nearParam === "1";
      const priceSort = (query.get("priceSort") ?? query.get("sortPrice") ?? "").trim().toLowerCase();
      const today = dayVN(now);
      const products = (await loadProducts(prisma, { status: "ACTIVE", isSellable: true })).filter(isPosSellable);
      const batches = await loadSaleBatches(prisma, { productId: { in: products.map((p) => p.id) } });
      let items = products
        .filter((p) => {
          if (code) return (p.barcode ?? "").toLowerCase() === code || p.sku.toLowerCase() === code;
          if (categoryCode && categoryCode !== "ALL" && p.categoryCode !== categoryCode && p.categoryName !== categoryCode) return false;
          if (brandCode && brandCode !== "ALL" && p.brandCode !== brandCode && p.brandName !== brandCode) return false;
          return !kw || p.sku.toLowerCase().includes(kw) || p.productName.toLowerCase().includes(kw) || (p.barcode ?? "").includes(kw);
        })
        .map((p) => {
          const lots = sellableBatches(batches, p.id, today);
          const total = sellableTotal(batches, p.id, today);
          if (total <= 0) return null;
          return {
            id: p.id, sku: p.sku, barcode: p.barcode ?? null, productName: p.productName, brandCode: p.brandCode, brandName: p.brandName,
            categoryCode: p.categoryCode, categoryName: p.categoryName, retailPrice: p.retailPrice, sellableQty: total,
            ...locationTotals(batches, p.id, today),
            firstLotCode: lots[0]?.lotCode ?? null, firstLotExpDate: lots[0]?.expDate ?? null,
            nearExpiry: lots[0] ? nearExpiryOf(lots[0].expDate, today, p) : false,
          };
        })
        .filter((p): p is NonNullable<typeof p> => p !== null);
      if (nearOnly) items = items.filter((p) => p.nearExpiry);
      if (priceSort === "asc") items.sort((a, b) => a.retailPrice - b.retailPrice);
      else if (priceSort === "desc") items.sort((a, b) => b.retailPrice - a.retailPrice);
      return ok(paginate(items, query, 24), "Lấy sản phẩm bán hàng thành công");
    },
  },
  {
    method: "GET",
    path: "/pos/products/:id/lots",
    permission: "POS_CHECKOUT",
    handler: async ({ params, now }) => {
      const productId = Number(params.id) || -1;
      const today = dayVN(now);
      const [product] = await loadProducts(prisma, { id: productId });
      const batches: SnapshotBatch[] = await loadSaleBatches(prisma, { productId });
      return ok(sellableBatches(batches, productId, today).map((b) => ({
        batchId: b.id, lotCode: b.lotCode, expDate: b.expDate, sellableQty: locationSellableQty(b, today),
        warehouseQty: locationSellableQty(b, today, false), displayQty: locationSellableQty(b, today, true),
        nearExpiry: product ? nearExpiryOf(b.expDate, today, product) : false,
      })), "Lấy danh sách lô bán được thành công");
    },
  },
  {
    method: "POST",
    path: "/orders/quote",
    permission: "POS_CHECKOUT",
    handler: async ({ body, now, permissions }) => {
      const cart = parseBody(cartSchema, body);
      assertCartPermissions(cart, permissions);
      const credit = await exchangeCreditOf(prisma, cart.exchangeReturnId);
      const snap = await loadSnapshot();
      const customer = await loadCustomer(prisma, cart.customerId);
      return ok(priceCart(snap, customer, cart, now, { exchangeCreditAmount: credit }).quote, "Tính giá thành công");
    },
  },
  {
    method: "POST",
    path: "/orders/complete",
    permission: "POS_CHECKOUT",
    handler: async ({ body, user, now, permissions }) => {
      const input = parseBody(completeSchema, body);
      assertCartPermissions(input, permissions);
      const id = input.paymentMethod === "BANK_TRANSFER"
        ? await startBankTransfer(input, user, now)
        : await completeSale(input, user, now);
      const order = toOrderRecord(await findOrder(String(id)));
      return ok(order, order.status === "PENDING_PAYMENT" ? "Đã tạo QR, chờ xác nhận thanh toán" : "Thanh toán thành công", 201);
    },
  },
  {
    method: "POST",
    path: "/payments/sepay/webhook",
    public: true,
    handler: async ({ body, headers, now }) => {
      const authorization = Array.isArray(headers.authorization) ? headers.authorization[0] : headers.authorization;
      return ok(await handleSepayWebhook(parseBody(sepayWebhookSchema, body), authorization, now), "Đã nhận webhook SePay");
    },
  },
  {
    method: "POST",
    path: "/orders/:id/payment/cancel",
    permission: "POS_CHECKOUT",
    handler: async ({ params, user }) => {
      const order = await findOrder(params.id);
      if (order.cashierId !== user.id) throw new HttpError(403, "AUTH_FORBIDDEN", "Chỉ thu ngân lập đơn mới được hủy thanh toán");
      if (order.status !== "PENDING_PAYMENT") {
        throw new HttpError(409, "POS_PAYMENT_NOT_PENDING", "Đơn không còn ở trạng thái chờ thanh toán");
      }
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "CANCELLED",
          paymentStatus: "CANCELLED",
          draftCart: PrismaNS.DbNull,
        },
      });
      return ok(toOrderListItem(await findOrder(String(order.id))), "Đã hủy thanh toán, hàng tồn kho chưa bị trừ");
    },
  },
  {
    method: "GET",
    path: "/orders/drafts",
    permission: "POS_CHECKOUT",
    handler: async ({ user }) => {
      const rows = await prisma.order.findMany({ where: { status: "DRAFT", cashierId: user.id }, include: orderInclude, orderBy: { createdAt: "desc" } });
      return ok(rows.map(toOrderListItem), "Lấy đơn nháp thành công");
    },
  },
  {
    method: "POST",
    path: "/orders/drafts",
    permission: "POS_CHECKOUT",
    handler: async ({ body, user, now, permissions }) => {
      const input = parseBody(draftSchema, body);
      assertCartPermissions(input, permissions);
      const { id, existed } = await saveDraft(input, user, now);
      return ok(toOrderRecord(await findOrder(String(id))), "Đã lưu đơn nháp", existed ? 200 : 201);
    },
  },
  {
    method: "POST",
    path: "/orders/:id/cancel",
    permission: "POS_CHECKOUT",
    handler: async ({ params, user }) => {
      const order = await findOrder(params.id);
      if (order.cashierId !== user.id) throw new HttpError(403, "AUTH_FORBIDDEN", "Chỉ thu ngân lập đơn mới được hủy đơn nháp");
      if (order.status !== "DRAFT") {
        throw new HttpError(409, "POS_ORDER_NOT_DRAFT", "Chỉ hủy được đơn nháp; chứng từ đã hoàn tất không sửa, không xóa");
      }
      await prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED", draftCart: PrismaNS.DbNull } });
      return ok(toOrderListItem(await findOrder(String(order.id))), "Đã hủy đơn nháp");
    },
  },
  {
    method: "GET",
    path: "/orders",
    permission: "POS_VIEW",
    handler: async ({ query, user, permissions }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const method = filterOf(query, "paymentMethod");
      const from = filterOf(query, "fromDate");
      const to = filterOf(query, "toDate");
      const shiftId = Number(query.get("shiftId")) || null;
      const range = from || to ? { ...(from ? { gte: startOfDayVN(from) } : {}), ...(to ? { lte: endOfDayVN(to) } : {}) } : null;
      const and: Prisma.OrderWhereInput[] = [];
      if (!canSeeAll(permissions)) and.push({ cashierId: user.id });
      if (kw) {
        and.push({
          OR: [
            { orderCode: { contains: kw, mode: "insensitive" } },
            { customer: { fullName: { contains: kw, mode: "insensitive" } } },
            { customer: { phoneNumber: { contains: kw } } },
          ],
        });
      }
      if (status) and.push({ status });
      if (method) and.push({ paymentMethod: method });
      if (shiftId) and.push({ shiftId });
      if (range) and.push({ OR: [{ completedAt: range }, { completedAt: null, createdAt: range }] });
      const where: Prisma.OrderWhereInput = { AND: and };
      const rows = await prisma.order.findMany({ where, include: orderInclude });
      rows.sort((a, b) => (b.completedAt ?? b.createdAt).getTime() - (a.completedAt ?? a.createdAt).getTime());
      const completed = rows.filter((o) => o.status === "COMPLETED");
      const summary = {
        completedCount: completed.length,
        // Doanh thu tính trước làm tròn tiền mặt.
        totalRevenue: completed.reduce((s, o) => s + num(o.totalAmount) - num(o.roundingAdjustment), 0),
        cashCollected: completed.filter((o) => o.paymentMethod === "CASH").reduce((s, o) => s + num(o.totalAmount) - num(o.exchangeCreditAmount), 0),
      };
      return ok({ ...paginate(rows.map(toOrderListItem), query, 10), summary }, "Lấy lịch sử đơn hàng thành công");
    },
  },
  {
    method: "GET",
    path: "/orders/:id",
    permission: "POS_VIEW",
    handler: async ({ params, user, permissions }) => {
      const order = await findOrder(params.id);
      if (!canSeeAll(permissions) && order.cashierId !== user.id) {
        throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn chỉ được xem đơn hàng do mình lập");
      }
      const returns = await prisma.returnOrder.findMany({ where: { originalOrderId: order.id }, include: returnInclude, orderBy: { createdAt: "desc" } });
      const returned: Record<number, number> = {};
      for (const r of returns) {
        if (r.status !== "COMPLETED") continue;
        for (const l of r.details) {
          const key = Number(l.orderDetailId);
          returned[key] = (returned[key] ?? 0) + (l.lineKind === "RETURN" ? l.quantity : 0);
        }
      }
      const shift = await prisma.cashierShift.findUnique({ where: { id: order.shiftId } });
      return ok({ order: toOrderRecord(order), returns: returns.map(toReturnListItem), returnedQuantities: returned, shiftCode: shift?.shiftCode ?? "" },
        "Lấy chi tiết đơn hàng thành công");
    },
  },
];

export { findOrder };
