import { randomBytes } from "node:crypto";
import { Prisma, type Product } from "@prisma/client";
import prisma from "../../config/prisma";
import type { CalculateOrderInput, CreateOrderInput } from "./order.schema";

const POINT_VALUE_VND = new Prisma.Decimal(100);
const MAX_POINTS_REDEMPTION_RATE = new Prisma.Decimal(0.5);
const LOYALTY_AMOUNT_PER_POINT_KEY = "LOYALTY_AMOUNT_PER_POINT";
const MAX_ORDER_AMOUNT = new Prisma.Decimal("9999999999.99");
const MONEY_ROUNDING = Prisma.Decimal.ROUND_HALF_UP;

type DbClient = typeof prisma | Prisma.TransactionClient;

type BatchAllocation = {
  batchId: number;
  lotCode: string;
  expDate: Date;
  quantity: number;
  costPrice: Prisma.Decimal;
  sourceLocation: "DISPLAY" | "WAREHOUSE";
};

type PricedLine = {
  product: Product;
  quantity: number;
  unitPrice: Prisma.Decimal;
  grossAmount: Prisma.Decimal;
  lineDiscount: Prisma.Decimal;
  tierDiscount: Prisma.Decimal;
  orderDiscount: Prisma.Decimal;
  pointsDiscount: Prisma.Decimal;
  batches: BatchAllocation[];
};

type SplitOrderLine = {
  product: Product;
  batch: BatchAllocation;
  lineDiscount: Prisma.Decimal;
  tierDiscount: Prisma.Decimal;
  orderDiscount: Prisma.Decimal;
  pointsDiscount: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
};

type OrderTotals = {
  subtotalAmount: Prisma.Decimal;
  lineDiscountAmount: Prisma.Decimal;
  tierDiscountAmount: Prisma.Decimal;
  orderDiscountAmount: Prisma.Decimal;
  pointsDiscountAmount: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
};

type PromotionEngineSnapshot = {
  tier1ItemDiscount: {
    promotions: Array<{ code: string; discountAmount: number }>;
    discountAmount: number;
  };
  tier2BuyXGetY: {
    promotions: Array<{ code: string; buyQuantity: number; giftSku: string; giftQuantity: number }>;
    gifts: Array<{ sku: string; quantity: number; giftTier: 2 }>;
  };
  tier3OrderTier: {
    promotionCode: string | null;
    stepMinOrderValue: number;
    discountPercent: number;
    discountAmount: number;
  };
  tier4ThresholdGift: {
    promotions: Array<{ code: string; thresholdAmount: number }>;
    gifts: Array<{ sku: string; quantity: number; giftTier: 4 }>;
  };
  voucher: {
    code: string | null;
    discountAmount: number;
  };
  totalPromotionDiscount: number;
};

function serviceError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function money(value: Prisma.Decimal.Value) {
  return new Prisma.Decimal(value).toDecimalPlaces(2, MONEY_ROUNDING);
}

function cents(value: Prisma.Decimal) {
  return value.mul(100).toDecimalPlaces(0, MONEY_ROUNDING).toNumber();
}

function fromCents(value: number) {
  return new Prisma.Decimal(value).div(100);
}

function allocateAmount(amount: Prisma.Decimal, weights: Prisma.Decimal[]) {
  const amountCents = BigInt(cents(amount));
  const weightCents = weights.map((weight) => BigInt(cents(weight)));
  const totalWeight = weightCents.reduce((sum, value) => sum + value, 0n);
  if (amountCents === 0n || totalWeight <= 0n) return weights.map(() => money(0));

  const shares = weightCents.map((weight, index) => {
    const numerator = amountCents * weight;
    return {
      index,
      cents: Number(numerator / totalWeight),
      remainder: numerator % totalWeight,
    };
  });
  let remainder = Number(amountCents - BigInt(shares.reduce((sum, share) => sum + share.cents, 0)));
  shares.sort((left, right) =>
    (left.remainder === right.remainder ? 0 : left.remainder > right.remainder ? -1 : 1)
    || left.index - right.index);
  for (let index = 0; remainder > 0; index += 1, remainder -= 1) {
    shares[index % shares.length].cents += 1;
  }
  shares.sort((left, right) => left.index - right.index);
  return shares.map(({ cents: shareCents }) => fromCents(shareCents));
}

function isWithinDateRange(startAt: Date, endAt: Date, current: Date) {
  return startAt <= current && current <= endAt;
}

function startOfBusinessDay(date: Date) {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return new Date(`${values.year}-${values.month}-${values.day}T00:00:00.000Z`);
}

function calculatePromotionDiscount(
  promotion: {
    promotionType: string;
    discountType: string | null;
    discountValue: Prisma.Decimal | null;
    maxDiscountAmount: Prisma.Decimal | null;
    minOrderValue: Prisma.Decimal;
    steps: Array<{
      minOrderValue: Prisma.Decimal;
      discountType: string;
      discountValue: Prisma.Decimal;
      maxDiscountAmount: Prisma.Decimal | null;
    }>;
  },
  amount: Prisma.Decimal,
  eligibilityAmount = amount,
) {
  if (eligibilityAmount.lessThan(promotion.minOrderValue)) {
    throw serviceError(422, "PROM_MIN_ORDER_NOT_MET", "Đơn hàng chưa đạt giá trị tối thiểu để áp dụng");
  }

  let discountType = promotion.discountType;
  let discountValue = promotion.discountValue;
  let maxDiscountAmount = promotion.maxDiscountAmount;

  if (promotion.promotionType === "STEP_DISCOUNT") {
    const step = [...promotion.steps]
      .filter((candidate) => eligibilityAmount.greaterThanOrEqualTo(candidate.minOrderValue))
      .sort((left, right) => right.minOrderValue.comparedTo(left.minOrderValue))[0];
    if (!step) {
      throw serviceError(422, "PROM_MIN_ORDER_NOT_MET", "Đơn hàng chưa đạt giá trị tối thiểu để áp dụng");
    }
    discountType = step.discountType;
    discountValue = step.discountValue;
    maxDiscountAmount = step.maxDiscountAmount;
  }

  if (!discountValue || !discountType) {
    throw serviceError(422, "PROM_VOUCHER_INVALID", "Mã giảm giá không hợp lệ");
  }

  let discount: Prisma.Decimal;
  if (discountType === "PERCENT") {
    discount = amount.mul(discountValue).div(100);
  } else if (discountType === "AMOUNT" || discountType === "FIXED") {
    discount = discountValue;
  } else {
    throw serviceError(422, "PROM_VOUCHER_INVALID", "Mã giảm giá không hợp lệ");
  }

  discount = money(discount);
  if (maxDiscountAmount && discount.greaterThan(maxDiscountAmount)) {
    discount = money(maxDiscountAmount);
  }
  return discount.lessThan(amount) ? discount : money(amount);
}

export class OrderService {
  async calculate(input: CalculateOrderInput) {
    const calculation = await prisma.$transaction((tx) => this.calculateCart(tx, input), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
    return calculation.response;
  }

  async create(input: CreateOrderInput, cashierId: number) {
    return prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.findFirst({
        where: { id: input.shiftId, cashierId, status: "OPEN", closedAt: null },
        select: { id: true },
      });
      if (!shift) {
        throw serviceError(409, "POS_SHIFT_NOT_OPEN", "Thu ngân chưa mở ca hoặc ca đã bị chốt");
      }

      const policy = await tx.returnPolicy.findFirst({
        where: { status: "ACTIVE", isDefault: true },
        orderBy: { id: "asc" },
        select: { id: true },
      });
      if (!policy) {
        throw serviceError(500, "POS_RETURN_POLICY_NOT_CONFIGURED", "Chưa cấu hình chính sách đổi trả mặc định");
      }

      const calculation = await this.calculateCart(tx, input);
      const returnWindow = calculation.customerId
        ? await tx.customer.findUnique({
          where: { id: calculation.customerId },
          select: { tier: { select: { returnWindowDays: true } } },
        })
        : null;
      const orderCode = this.createOrderCode();
      const order = await tx.order.create({
        data: {
          orderCode,
          shiftId: shift.id,
          cashierId,
          customerId: calculation.customerId,
          policyId: policy.id,
          tierReturnWindowDays: returnWindow?.tier.returnWindowDays ?? null,
          orderPromotionId: calculation.promotionId,
          subtotalAmount: calculation.totals.subtotalAmount,
          lineDiscountAmount: calculation.totals.lineDiscountAmount,
          tierDiscountAmount: calculation.totals.tierDiscountAmount,
          orderDiscountAmount: calculation.totals.orderDiscountAmount,
          pointsUsed: input.pointsUsed,
          pointsDiscountAmount: calculation.totals.pointsDiscountAmount,
          discountAmount: calculation.totals.discountAmount,
          taxAmount: calculation.totals.taxAmount,
          totalAmount: calculation.totals.totalAmount,
          promotionSnapshot: calculation.response.promotionEngine,
          status: input.saveAsDraft ? "DRAFT" : "WAITING_FOR_PAYMENT",
        },
      });

      const items = [];
      for (const line of calculation.lines) {
        const detail = await tx.orderDetail.create({
          data: {
            orderId: order.id,
            productId: line.product.id,
            batchId: line.batch.batchId,
            quantity: line.batch.quantity,
            sourceLocation: line.batch.sourceLocation,
            unitPrice: line.product.retailPrice,
            costPrice: line.batch.costPrice,
            taxRate: line.product.taxRate,
            taxAmount: line.taxAmount,
            lineType: "NORMAL",
            isGift: false,
            giftTier: null,
            promotionCode: input.voucherCode?.trim().toUpperCase() ?? null,
            originalUnitPrice: line.product.retailPrice,
            lineDiscount: line.lineDiscount,
            tierDiscount: line.tierDiscount,
            orderDiscount: line.orderDiscount,
            pointsDiscount: line.pointsDiscount,
            lineTotal: line.lineTotal,
          },
        });
        items.push({
          orderDetailId: Number(detail.id),
          sku: line.product.sku,
          batchId: line.batch.batchId,
          lotCode: line.batch.lotCode,
          quantity: line.batch.quantity,
          sourceLocation: line.batch.sourceLocation,
          unitPrice: line.product.retailPrice.toNumber(),
          lineDiscount: line.lineDiscount.toNumber(),
          tierDiscount: line.tierDiscount.toNumber(),
          orderDiscount: line.orderDiscount.toNumber(),
          pointsDiscount: line.pointsDiscount.toNumber(),
          lineTotal: line.lineTotal.toNumber(),
        });
      }

      for (const gift of [
        ...calculation.response.promotionEngine.tier2BuyXGetY.gifts,
        ...calculation.response.promotionEngine.tier4ThresholdGift.gifts,
      ]) {
        const giftProduct = await tx.product.findUnique({
          where: { sku: gift.sku },
          include: {
            batches: {
              where: { expDate: { gte: new Date() }, lockedByCheckId: null },
              orderBy: [{ expDate: "asc" }, { id: "asc" }],
            },
          },
        });
        if (!giftProduct) continue;
        let remainingGiftQty = gift.quantity;
        for (const batch of giftProduct.batches) {
          if (remainingGiftQty <= 0) break;
          const available = batch.onHandQty - batch.warehouseQuantity - batch.blockedQty;
          if (available <= 0) continue;
          const giftQty = Math.min(available, remainingGiftQty);
          await tx.orderDetail.create({
            data: {
              orderId: order.id,
              productId: giftProduct.id,
              batchId: batch.id,
              quantity: giftQty,
              sourceLocation: "DISPLAY",
              unitPrice: new Prisma.Decimal(0),
              originalUnitPrice: giftProduct.retailPrice,
              costPrice: batch.costPrice,
              taxRate: giftProduct.taxRate,
              taxAmount: new Prisma.Decimal(0),
              lineType: "GIFT",
              isGift: true,
              giftTier: gift.giftTier,
              promotionCode: giftProduct.sku,
              lineDiscount: new Prisma.Decimal(0),
              tierDiscount: new Prisma.Decimal(0),
              orderDiscount: new Prisma.Decimal(0),
              pointsDiscount: new Prisma.Decimal(0),
              lineTotal: new Prisma.Decimal(0),
            },
          });
          items.push({
            orderDetailId: null,
            sku: giftProduct.sku,
            batchId: batch.id,
            lotCode: batch.lotCode,
            quantity: giftQty,
            sourceLocation: "DISPLAY",
            unitPrice: 0,
            originalUnitPrice: giftProduct.retailPrice.toNumber(),
            isGift: true,
            giftTier: gift.giftTier,
            lineDiscount: 0,
            tierDiscount: 0,
            orderDiscount: 0,
            pointsDiscount: 0,
            lineTotal: 0,
          });
          remainingGiftQty -= giftQty;
        }
      }

      return {
        orderCode: order.orderCode,
        shiftId: order.shiftId,
        status: order.status,
        items,
        ...this.serializeTotals(calculation.totals),
        pointsUsed: order.pointsUsed,
        loyaltyPoints: calculation.response.loyaltyPoints,
        vatAmount: calculation.totals.taxAmount.toNumber(),
        promotionEngine: calculation.response.promotionEngine,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async listDrafts(query: { page: number; pageSize: number }, cashierId: number) {
    const where = { cashierId, status: "DRAFT" };
    const [orders, totalItems] = await Promise.all([
      prisma.order.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: "desc" },
        include: { customer: { select: { customerCode: true } } },
      }),
      prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) => ({
        orderCode: order.orderCode,
        customerCode: order.customer?.customerCode ?? null,
        totalAmount: order.totalAmount.toNumber(),
        createdAt: order.createdAt,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async applyVoucher(orderCode: string, voucherCode: string, cashierId: number) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { orderCode, cashierId },
        include: {
          customer: { include: { tier: true } },
          orderDetails: { orderBy: { id: "asc" } },
        },
      });
      if (!order) throw serviceError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
      if (order.status !== "DRAFT" && order.status !== "WAITING_FOR_PAYMENT") {
        throw serviceError(409, "POS_ORDER_NOT_PAYABLE", "Không thể áp dụng voucher cho đơn hàng này");
      }

      const promotion = await this.getValidVoucher(
        tx,
        voucherCode,
        order.customer,
        order.subtotalAmount,
      );
      const discountBase = order.subtotalAmount
        .minus(order.lineDiscountAmount)
        .minus(order.tierDiscountAmount);
      const orderDiscount = calculatePromotionDiscount(promotion, discountBase, order.subtotalAmount);
      const pointsDiscount = money(new Prisma.Decimal(order.pointsUsed).mul(POINT_VALUE_VND));
      const remaining = discountBase.minus(orderDiscount);
      if (pointsDiscount.greaterThan(remaining)) {
        throw serviceError(422, "CUS_POINTS_INSUFFICIENT", "Số điểm dùng vượt quá giá trị còn lại của đơn hàng");
      }
      if (pointsDiscount.greaterThan(money(remaining.mul(MAX_POINTS_REDEMPTION_RATE)))) {
        throw serviceError(422, "CUS_POINTS_LIMIT_EXCEEDED", "Chỉ được dùng điểm tối đa bằng 50% giá trị đơn hàng");
      }

      const detailWeights = order.orderDetails.map((detail) =>
        money(detail.unitPrice.mul(detail.quantity).minus(detail.lineDiscount).minus(detail.tierDiscount)));
      const orderDiscounts = allocateAmount(orderDiscount, detailWeights);
      const pointWeights = detailWeights.map((weight, index) => weight.minus(orderDiscounts[index]));
      const pointDiscounts = allocateAmount(pointsDiscount, pointWeights);
      let taxAmount = money(0);
      let netAmount = money(0);

      for (const [index, detail] of order.orderDetails.entries()) {
        const lineTotal = money(
          detailWeights[index].minus(orderDiscounts[index]).minus(pointDiscounts[index]),
        );
        const lineTax = money(lineTotal.mul(detail.taxRate));
        taxAmount = taxAmount.plus(lineTax);
        netAmount = netAmount.plus(lineTotal);
        await tx.orderDetail.update({
          where: { id: detail.id },
          data: {
            orderDiscount: orderDiscounts[index],
            pointsDiscount: pointDiscounts[index],
            lineTotal,
            taxAmount: lineTax,
          },
        });
      }

      const totals = {
        ...this.orderTotalsFromRecord(order),
        orderDiscountAmount: orderDiscount,
        pointsDiscountAmount: pointsDiscount,
        discountAmount: order.lineDiscountAmount
          .plus(order.tierDiscountAmount)
          .plus(orderDiscount)
          .plus(pointsDiscount),
        taxAmount: money(taxAmount),
        totalAmount: money(netAmount.plus(taxAmount)),
      };

      await tx.order.update({
        where: { id: order.id },
        data: {
          orderPromotionId: promotion.id,
          orderDiscountAmount: orderDiscount,
          pointsDiscountAmount: pointsDiscount,
          discountAmount: totals.discountAmount,
          taxAmount: totals.taxAmount,
          totalAmount: totals.totalAmount,
        },
      });

      return {
        orderCode: order.orderCode,
        voucherCode: promotion.voucherCode,
        discountAmount: orderDiscount.toNumber(),
        totalAmount: totals.totalAmount.toNumber(),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async cancelOrder(orderCode: string, cashierId: number) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { orderCode, cashierId },
        select: { id: true, orderCode: true, status: true, orderPromotionId: true },
      });
      if (!order) throw serviceError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
      if (order.status !== "DRAFT" && order.status !== "WAITING_FOR_PAYMENT") {
        throw serviceError(409, "POS_ORDER_NOT_CANCELLABLE", "Chỉ hủy được đơn nháp hoặc đơn chờ thanh toán");
      }
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: { in: ["DRAFT", "WAITING_FOR_PAYMENT"] } },
        data: { status: "CANCELLED" },
      });
      if (updated.count !== 1) throw serviceError(409, "POS_ORDER_NOT_CANCELLABLE", "Trạng thái đơn hàng đã thay đổi");

      return {
        orderCode,
        status: "CANCELLED",
        voucherRestored: false,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async removeVoucher(orderCode: string, cashierId: number) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { orderCode, cashierId },
        include: { orderDetails: { orderBy: { id: "asc" } } },
      });
      if (!order) throw serviceError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
      if (order.status !== "DRAFT" && order.status !== "WAITING_FOR_PAYMENT") {
        throw serviceError(409, "POS_ORDER_NOT_PAYABLE", "Không thể gỡ voucher khỏi đơn đã thanh toán");
      }
      if (order.orderPromotionId === null) {
        throw serviceError(409, "PROM_VOUCHER_NOT_APPLIED", "Đơn hàng chưa áp dụng voucher");
      }

      let taxAmount = money(0);
      let netAmount = money(0);
      for (const detail of order.orderDetails) {
        const lineTotal = money(
          detail.unitPrice
            .mul(detail.quantity)
            .minus(detail.lineDiscount)
            .minus(detail.tierDiscount)
            .minus(detail.pointsDiscount),
        );
        const lineTax = money(lineTotal.mul(detail.taxRate));
        taxAmount = taxAmount.plus(lineTax);
        netAmount = netAmount.plus(lineTotal);
        await tx.orderDetail.update({
          where: { id: detail.id },
          data: {
            orderDiscount: money(0),
            lineTotal,
            taxAmount: lineTax,
          },
        });
      }
      const discountAmount = money(
        order.lineDiscountAmount
          .plus(order.tierDiscountAmount)
          .plus(order.pointsDiscountAmount),
      );
      await tx.order.update({
        where: { id: order.id },
        data: {
          orderPromotionId: null,
          orderDiscountAmount: money(0),
          discountAmount,
          taxAmount,
          totalAmount: money(netAmount.plus(taxAmount)),
        },
      });
      return {
        orderCode,
        voucherCode: null,
        discountAmount: 0,
        taxAmount: taxAmount.toNumber(),
        totalAmount: money(netAmount.plus(taxAmount)).toNumber(),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async pay(
    orderCode: string,
    input: { paymentMethod: "CASH" | "BANK_TRANSFER" | "CARD"; amountReceived?: number },
    cashierId: number,
  ) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { orderCode, cashierId },
        include: {
          customer: { include: { tier: true } },
          orderDetails: true,
        },
      });
      if (!order) throw serviceError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
      if (order.status === "COMPLETED") {
        throw serviceError(409, "POS_ORDER_ALREADY_PAID", "Hóa đơn đã được xuất trước đó, chỉ cho phép in lại");
      }
      if (order.status !== "WAITING_FOR_PAYMENT") {
        throw serviceError(409, "POS_ORDER_NOT_PAYABLE", "Đơn hàng chưa sẵn sàng thanh toán");
      }
      const shift = await tx.cashierShift.findFirst({
        where: { id: order.shiftId, cashierId, status: "OPEN", closedAt: null },
        select: { id: true },
      });
      if (!shift) {
        throw serviceError(409, "POS_SHIFT_NOT_OPEN", "Ca tạo đơn đã được chốt, không thể thanh toán đơn");
      }
      const amountDue = order.totalAmount.greaterThan(order.exchangeCreditAmount)
        ? money(order.totalAmount.minus(order.exchangeCreditAmount))
        : money(0);
      if (order.orderPromotionId !== null) {
        const appliedPromotion = await tx.promotion.findUnique({
          where: { id: order.orderPromotionId },
          select: { voucherCode: true },
        });
        if (!appliedPromotion?.voucherCode) {
          throw serviceError(422, "PROM_VOUCHER_INVALID", "Mã voucher không hợp lệ hoặc hết hạn");
        }
        await this.getValidVoucher(
          tx,
          appliedPromotion.voucherCode,
          order.customer,
          order.subtotalAmount,
        );
      }

      if (input.paymentMethod === "CASH") {
        if (input.amountReceived === undefined || input.amountReceived < amountDue.toNumber()) {
          throw serviceError(422, "POS_CASH_NOT_ENOUGH", "Số tiền khách đưa nhỏ hơn tổng thanh toán");
        }
      }

      const quantitiesByLocation = new Map<string, { batchId: number; quantity: number; sourceLocation: "DISPLAY" | "WAREHOUSE" }>();
      for (const detail of order.orderDetails) {
        const sourceLocation = detail.sourceLocation as "DISPLAY" | "WAREHOUSE";
        const key = `${detail.batchId}:${sourceLocation}`;
        const existing = quantitiesByLocation.get(key);
        quantitiesByLocation.set(key, {
          batchId: detail.batchId,
          quantity: (existing?.quantity ?? 0) + detail.quantity,
          sourceLocation,
        });
      }

      for (const { batchId, quantity, sourceLocation } of quantitiesByLocation.values()) {
        const updatedBatches = sourceLocation === "WAREHOUSE"
          ? await tx.$queryRaw<Array<{ on_hand_qty: number }>>`
            UPDATE "BATCHES"
            SET "on_hand_qty" = "on_hand_qty" - ${quantity},
                "warehouse_quantity" = "warehouse_quantity" - ${quantity}
            WHERE "batch_id" = ${batchId}
              AND "warehouse_quantity" - "blocked_qty" >= ${quantity}
              AND "locked_by_check_id" IS NULL
              AND "exp_date" >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            RETURNING "on_hand_qty"
          `
          : await tx.$queryRaw<Array<{ on_hand_qty: number }>>`
            UPDATE "BATCHES"
            SET "on_hand_qty" = "on_hand_qty" - ${quantity}
            WHERE "batch_id" = ${batchId}
              AND ("on_hand_qty" - "warehouse_quantity") - "blocked_qty" >= ${quantity}
              AND "locked_by_check_id" IS NULL
              AND "exp_date" >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            RETURNING "on_hand_qty"
          `;
        if (updatedBatches.length !== 1) {
          throw serviceError(409, "STK_BATCH_CONFLICT", "Lô hàng vừa bị khóa kiểm kho hoặc hết tồn");
        }

        await tx.stockMovement.create({
          data: {
            batchId,
            referenceType: "SALE",
            referenceId: BigInt(order.id),
            quantityChange: -quantity,
            balanceAfter: updatedBatches[0].on_hand_qty,
            reason: `Thanh toán đơn ${order.orderCode}`,
            createdBy: cashierId,
          },
        });
      }

      let earnedPoints = 0;
      if (order.customerId !== null) {
        earnedPoints = await this.calculateEarnedPoints(tx, order.subtotalAmount);
        const balanceUpdate = await tx.customer.updateMany({
          where: {
            id: order.customerId,
            rewardPoints: { gte: order.pointsUsed },
          },
          data: {
            rewardPoints: { increment: earnedPoints - order.pointsUsed },
            totalSpent: { increment: order.totalAmount },
          },
        });
        if (balanceUpdate.count !== 1) {
          throw serviceError(422, "CUS_POINTS_INSUFFICIENT", "Số điểm khách muốn dùng vượt quá số dư hiện có");
        }

        const customer = await tx.customer.findUniqueOrThrow({ where: { id: order.customerId } });
        if (order.pointsUsed > 0) {
          await tx.pointHistory.create({
            data: {
              customerId: order.customerId,
              orderId: order.id,
              actionType: "REDEEM",
              pointsChanged: -order.pointsUsed,
              balanceAfter: customer.rewardPoints - earnedPoints,
            },
          });
        }
        if (earnedPoints > 0) {
          await tx.pointHistory.create({
            data: {
              customerId: order.customerId,
              orderId: order.id,
              actionType: "EARN",
              pointsChanged: earnedPoints,
              balanceAfter: customer.rewardPoints,
            },
          });
        }

        const nextTier = await tx.customerTier.findFirst({
          where: { minSpend: { lte: customer.totalSpent } },
          orderBy: { minSpend: "desc" },
          select: { id: true },
        });
        if (nextTier && nextTier.id !== customer.tierId) {
          await tx.customer.update({
            where: { id: customer.id },
            data: { tierId: nextTier.id },
          });
        }
      }

      const amountReceived = input.paymentMethod === "CASH"
        ? new Prisma.Decimal(input.amountReceived!)
        : null;
      const changeDue = amountReceived === null
        ? null
        : money(new Prisma.Decimal(amountReceived).minus(amountDue));
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: "WAITING_FOR_PAYMENT" },
        data: {
          status: "COMPLETED",
          paymentMethod: input.paymentMethod,
          amountReceived,
          changeDue,
          completedAt: new Date(),
        },
      });
      if (updated.count !== 1) {
        throw serviceError(409, "POS_ORDER_ALREADY_PAID", "Hóa đơn đã được xuất trước đó, chỉ cho phép in lại");
      }

      return {
        orderCode: order.orderCode,
        status: "COMPLETED",
        paymentMethod: input.paymentMethod,
        totalAmount: order.totalAmount.toNumber(),
        exchangeCreditAmount: order.exchangeCreditAmount.toNumber(),
        amountDue: amountDue.toNumber(),
        amountReceived: amountReceived?.toNumber() ?? null,
        changeDue: changeDue?.toNumber() ?? null,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async calculateCart(db: DbClient, input: CalculateOrderInput) {
    const mergedItems = new Map<string, { sku: string; quantity: number; sourceLocation: "DISPLAY" | "WAREHOUSE" }>();
    for (const item of input.items) {
      const sourceLocation = item.sourceLocation;
      const key = `${item.sku}|${sourceLocation}`;
      const existing = mergedItems.get(key);
      const mergedQuantity = (existing?.quantity ?? 0) + item.quantity;
      if (mergedQuantity > 2147483647) {
        throw serviceError(422, "POS_QUANTITY_INVALID", "Số lượng sản phẩm không hợp lệ");
      }
      mergedItems.set(key, { sku: item.sku, quantity: mergedQuantity, sourceLocation });
    }
    const skus = [...new Set([...mergedItems.values()].map((item) => item.sku))];
    const today = startOfBusinessDay(new Date());
    const products = await db.product.findMany({
      where: { sku: { in: skus } },
      include: {
        batches: {
          where: { expDate: { gte: today }, lockedByCheckId: null },
          orderBy: [{ expDate: "asc" }, { id: "asc" }],
        },
      },
    });
    const productBySku = new Map(products.map((product) => [product.sku, product]));
    const pricedLines: PricedLine[] = [];

    for (const item of mergedItems.values()) {
      const { sku, quantity, sourceLocation } = item;
      const product = productBySku.get(sku);
      if (!product || !product.isSellable || product.status !== "ACTIVE") {
        throw serviceError(
          422,
          "STK_PRODUCT_NOT_SELLABLE",
          "Sản phẩm không đủ điều kiện bán (hết hàng hoặc chỉ còn lô hết hạn/bị chặn)",
        );
      }

      let remaining = quantity;
      const batches: BatchAllocation[] = [];
      for (const batch of product.batches) {
        const displayQuantity = batch.onHandQty - batch.warehouseQuantity;
        const available = sourceLocation === "WAREHOUSE"
          ? batch.warehouseQuantity - batch.blockedQty
          : displayQuantity - batch.blockedQty;
        if (available <= 0) continue;
        const allocated = Math.min(available, remaining);
        batches.push({
          batchId: batch.id,
          lotCode: batch.lotCode,
          expDate: batch.expDate,
          quantity: allocated,
          costPrice: batch.costPrice,
          sourceLocation,
        });
        remaining -= allocated;
        if (remaining === 0) break;
      }
      if (remaining > 0) {
        throw serviceError(
          422,
          "STK_PRODUCT_NOT_SELLABLE",
          "Sản phẩm không đủ điều kiện bán (hết hàng hoặc chỉ còn lô hết hạn/bị chặn)",
        );
      }
      const unitPrice = money(product.retailPrice);
      pricedLines.push({
        product,
        quantity,
        unitPrice,
        grossAmount: money(unitPrice.mul(quantity)),
        lineDiscount: money(0),
        tierDiscount: money(0),
        orderDiscount: money(0),
        pointsDiscount: money(0),
        batches,
      });
    }

    const customer = input.customerCode
      ? await db.customer.findUnique({
        where: { customerCode: input.customerCode },
        include: { tier: true },
      })
      : null;
    if (input.customerCode && !customer) {
      throw serviceError(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng");
    }
    if (customer && customer.status !== "ACTIVE") {
      throw serviceError(422, "CUS_NOT_ACTIVE", "Khách hàng không ở trạng thái hoạt động");
    }
    if (input.pointsUsed > 0 && !customer) {
      throw serviceError(422, "CUS_POINTS_INSUFFICIENT", "Cần chọn khách hàng để sử dụng điểm");
    }
    if (customer && input.pointsUsed > customer.rewardPoints) {
      throw serviceError(422, "CUS_POINTS_INSUFFICIENT", "Số điểm khách muốn dùng vượt quá số dư hiện có");
    }

    const subtotalAmount = money(pricedLines.reduce(
      (sum, line) => sum.plus(line.grossAmount),
      money(0),
    ));
    if (subtotalAmount.greaterThan(MAX_ORDER_AMOUNT)) {
      throw serviceError(422, "POS_ORDER_AMOUNT_INVALID", "Tổng giá trị đơn hàng vượt giới hạn cho phép");
    }
    if (customer) {
      const tierDiscount = money(
        subtotalAmount.mul(customer.tier.discountRate),
      );
      const allocatedTierDiscounts = allocateAmount(
        tierDiscount,
        pricedLines.map((line) => line.grossAmount),
      );
      pricedLines.forEach((line, index) => {
        line.tierDiscount = allocatedTierDiscounts[index];
      });
    }
    const lineDiscountAmount = money(0);
    const fourTier = await this.calculateFourTierPromotions(
      db,
      pricedLines,
      subtotalAmount,
      input.voucherCode?.trim().toUpperCase() ?? null,
    );
    const allocatedTier3Discounts = allocateAmount(
      fourTier.tier3Discount,
      pricedLines.map((line) => line.grossAmount.minus(line.lineDiscount).minus(line.tierDiscount)),
    );
    pricedLines.forEach((line, index) => {
      line.tierDiscount = line.tierDiscount.plus(allocatedTier3Discounts[index]);
    });
    const tierDiscountAmount = money(pricedLines.reduce(
      (sum, line) => sum.plus(line.tierDiscount),
      money(0),
    ));
    const lineDiscountAmountAfterTier1 = money(pricedLines.reduce(
      (sum, line) => sum.plus(line.lineDiscount),
      money(0),
    ));
    const tier3Base = subtotalAmount
      .minus(lineDiscountAmountAfterTier1)
      .minus(tierDiscountAmount);
    const voucherBase = tier3Base.minus(fourTier.tier3Discount);

    const promotion = input.voucherCode
      ? await this.getValidVoucher(db, input.voucherCode, customer, subtotalAmount)
      : null;
    const orderDiscountAmount = promotion
      ? calculatePromotionDiscount(promotion, voucherBase, subtotalAmount)
      : money(0);
    const allocatedOrderDiscounts = allocateAmount(
      orderDiscountAmount,
      pricedLines.map((line) => line.grossAmount.minus(line.lineDiscount).minus(line.tierDiscount)),
    );
    pricedLines.forEach((line, index) => {
      line.orderDiscount = allocatedOrderDiscounts[index];
    });
    fourTier.engineSnapshot.voucher.discountAmount = orderDiscountAmount.toNumber();

    const pointsDiscountAmount = money(new Prisma.Decimal(input.pointsUsed).mul(POINT_VALUE_VND));
    const afterPromotions = voucherBase.minus(orderDiscountAmount);
    if (pointsDiscountAmount.greaterThan(afterPromotions)) {
      throw serviceError(422, "CUS_POINTS_INSUFFICIENT", "Số điểm dùng vượt quá giá trị còn lại của đơn hàng");
    }
    if (pointsDiscountAmount.greaterThan(money(afterPromotions.mul(MAX_POINTS_REDEMPTION_RATE)))) {
      throw serviceError(422, "CUS_POINTS_LIMIT_EXCEEDED", "Chỉ được dùng điểm tối đa bằng 50% giá trị đơn hàng");
    }
    const allocatedPointDiscounts = allocateAmount(
      pointsDiscountAmount,
      pricedLines.map((line) =>
        line.grossAmount.minus(line.lineDiscount).minus(line.tierDiscount).minus(line.orderDiscount)),
    );
    pricedLines.forEach((line, index) => {
      line.pointsDiscount = allocatedPointDiscounts[index];
    });

    const splitLines: SplitOrderLine[] = [];
    for (const line of pricedLines) {
      const quantities = line.batches.map((batch) => new Prisma.Decimal(batch.quantity));
      const lineDiscounts = allocateAmount(line.lineDiscount, quantities);
      const tierDiscounts = allocateAmount(line.tierDiscount, quantities);
      const orderDiscounts = allocateAmount(line.orderDiscount, quantities);
      const pointDiscounts = allocateAmount(line.pointsDiscount, quantities);
      for (const [index, batch] of line.batches.entries()) {
        const lineTotal = money(
          line.unitPrice.mul(batch.quantity)
            .minus(lineDiscounts[index])
            .minus(tierDiscounts[index])
            .minus(orderDiscounts[index])
            .minus(pointDiscounts[index]),
        );
        splitLines.push({
          product: line.product,
          batch,
          lineDiscount: lineDiscounts[index],
          tierDiscount: tierDiscounts[index],
          orderDiscount: orderDiscounts[index],
          pointsDiscount: pointDiscounts[index],
          lineTotal,
          taxAmount: money(lineTotal.mul(line.product.taxRate)),
        });
      }
    }

    const taxAmount = money(splitLines.reduce((sum, line) => sum.plus(line.taxAmount), money(0)));
    const netAmount = money(splitLines.reduce((sum, line) => sum.plus(line.lineTotal), money(0)));
    const totalAmount = money(netAmount.plus(taxAmount));
    if (taxAmount.greaterThan(MAX_ORDER_AMOUNT) || totalAmount.greaterThan(MAX_ORDER_AMOUNT)) {
      throw serviceError(422, "POS_ORDER_AMOUNT_INVALID", "Tổng giá trị đơn hàng vượt giới hạn cho phép");
    }
    const discountAmount = money(
      lineDiscountAmountAfterTier1
        .plus(tierDiscountAmount)
        .plus(fourTier.tier3Discount)
        .plus(orderDiscountAmount)
        .plus(pointsDiscountAmount),
    );
    fourTier.engineSnapshot.totalPromotionDiscount =
      lineDiscountAmountAfterTier1.plus(fourTier.tier3Discount).plus(orderDiscountAmount).toNumber();
    const totals: OrderTotals = {
      subtotalAmount,
      lineDiscountAmount,
      tierDiscountAmount,
      orderDiscountAmount,
      pointsDiscountAmount,
      discountAmount,
      taxAmount,
      totalAmount,
    };
    const earnedPoints = customer
      ? await this.calculateEarnedPoints(db, subtotalAmount)
      : 0;
    const itemsBySku = new Map<string, { sku: string; productName: string; quantity: number; unitPrice: number; lineTotal: Prisma.Decimal }>();
    for (const line of splitLines) {
      const current = itemsBySku.get(line.product.sku) ?? {
        sku: line.product.sku,
        productName: line.product.productName,
        quantity: 0,
        unitPrice: line.product.retailPrice.toNumber(),
        lineTotal: money(0),
      };
      current.quantity += line.batch.quantity;
      current.lineTotal = current.lineTotal.plus(line.lineTotal);
      itemsBySku.set(line.product.sku, current);
    }

    return {
      customerId: customer?.id ?? null,
      promotionId: promotion?.id ?? null,
      lines: splitLines,
      totals,
      response: {
        ...this.serializeTotals(totals),
        pointsUsed: input.pointsUsed,
          loyaltyPoints: earnedPoints,
          vatAmount: totals.taxAmount.toNumber(),
          promotionEngine: fourTier.engineSnapshot,
        earnedPoints,
        items: [...itemsBySku.values()].map((item) => ({
          sku: item.sku,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: money(item.lineTotal).toNumber(),
        })),
      },
    };
  }

  private async calculateFourTierPromotions(
    db: DbClient,
    pricedLines: PricedLine[],
    subtotalAmount: Prisma.Decimal,
    voucherCode: string | null,
  ) {
    const now = new Date();
    const promotions = await db.promotion.findMany({
      where: {
        status: "ACTIVE",
        promotionTier: { in: [1, 2, 3, 4] },
        startAt: { lte: now },
        endAt: { gte: now },
      },
      include: {
        items: { include: { product: { select: { id: true, sku: true, retailPrice: true } } } },
        steps: true,
      },
      orderBy: [{ promotionTier: "asc" }, { id: "asc" }],
    });

    let tier1Discount = money(0);
    const tier1Promotions: Array<{ code: string; discountAmount: number }> = [];
    for (const promotion of promotions.filter((item) => item.promotionTier === 1)) {
      let promotionCode = promotion.voucherCode ?? `PROMO_${promotion.id}`;
      let promotionDiscount = money(0);
      for (const line of pricedLines) {
        const item = promotion.items.find((candidate) =>
          candidate.product.id === line.product.id && candidate.role === "TARGET");
        if (!item) continue;
        const eligibleQty = line.quantity;
        const discount = promotion.discountType === "PERCENT"
          ? money(line.grossAmount.mul(promotion.discountValue ?? 0).div(100))
          : money(promotion.discountValue ?? 0).mul(Math.min(eligibleQty, item.quantity));
        const lineDiscount = discount.lessThan(line.grossAmount) ? discount : line.grossAmount;
        line.lineDiscount = line.lineDiscount.plus(lineDiscount);
        promotionDiscount = promotionDiscount.plus(lineDiscount);
      }
      if (promotionDiscount.greaterThan(0)) {
        tier1Discount = tier1Discount.plus(promotionDiscount);
        tier1Promotions.push({ code: promotionCode, discountAmount: promotionDiscount.toNumber() });
      }
    }

    const tier2Gifts: Array<{ sku: string; quantity: number; giftTier: 2 }> = [];
    const tier2Promotions: Array<{ code: string; buyQuantity: number; giftSku: string; giftQuantity: number }> = [];
    for (const promotion of promotions.filter((item) => item.promotionTier === 2)) {
      if (!promotion.buySku || !promotion.giftSku || !promotion.buyQuantity) continue;
      const boughtQty = pricedLines
        .filter((line) => line.product.sku === promotion.buySku)
        .reduce((sum, line) => sum + line.quantity, 0);
      if (boughtQty < promotion.buyQuantity) continue;
      const giftQuantity = promotion.isRepeatable
        ? Math.floor(boughtQty / promotion.buyQuantity) * (promotion.maxQuantity ?? 1)
        : Math.min(promotion.maxQuantity ?? 1, 1);
      const existing = tier2Gifts.find((gift) => gift.sku === promotion.giftSku);
      if (existing) existing.quantity += giftQuantity;
      else tier2Gifts.push({ sku: promotion.giftSku, quantity: giftQuantity, giftTier: 2 });
      tier2Promotions.push({
        code: promotion.voucherCode ?? `PROMO_${promotion.id}`,
        buyQuantity: promotion.buyQuantity,
        giftSku: promotion.giftSku,
        giftQuantity,
      });
    }

    const tier3Base = subtotalAmount.minus(tier1Discount);
    let tier3Discount = money(0);
    let tier3PromotionCode: string | null = null;
    let tier3StepMinOrderValue = 0;
    let tier3DiscountPercent = 0;
    const tier3Promotions = promotions.filter((item) => item.promotionTier === 3);
    for (const promotion of tier3Promotions) {
      const step = [...promotion.steps]
        .filter((candidate) => tier3Base.greaterThanOrEqualTo(candidate.minOrderValue))
        .sort((left, right) => right.minOrderValue.comparedTo(left.minOrderValue))[0];
      if (!step) continue;
      const percent = step.discountType === "PERCENT" ? step.discountValue : new Prisma.Decimal(0);
      const discount = step.discountType === "PERCENT"
        ? money(tier3Base.mul(percent).div(100))
        : money(step.discountValue);
      const candidateDiscount = step.maxDiscountAmount && discount.greaterThan(step.maxDiscountAmount)
        ? money(step.maxDiscountAmount)
        : discount;
      if (candidateDiscount.greaterThan(tier3Discount)) {
        tier3Discount = candidateDiscount.lessThan(tier3Base) ? candidateDiscount : tier3Base;
        tier3PromotionCode = promotion.voucherCode ?? `PROMO_${promotion.id}`;
        tier3StepMinOrderValue = step.minOrderValue.toNumber();
        tier3DiscountPercent = percent.toNumber();
      }
    }

    const tier4Gifts: Array<{ sku: string; quantity: number; giftTier: 4 }> = [];
    const tier4Promotions: Array<{ code: string; thresholdAmount: number }> = [];
    for (const promotion of promotions.filter((item) => item.promotionTier === 4)) {
      const threshold = promotion.thresholdAmount ?? money(0);
      if (!promotion.giftSku || tier3Base.minus(tier3Discount).lessThan(threshold)) continue;
      const existing = tier4Gifts.find((gift) => gift.sku === promotion.giftSku);
      if (existing) existing.quantity += promotion.maxQuantity ?? 1;
      else tier4Gifts.push({ sku: promotion.giftSku, quantity: promotion.maxQuantity ?? 1, giftTier: 4 });
      tier4Promotions.push({
        code: promotion.voucherCode ?? `PROMO_${promotion.id}`,
        thresholdAmount: threshold.toNumber(),
      });
    }

    const engineSnapshot: PromotionEngineSnapshot = {
      tier1ItemDiscount: {
        promotions: tier1Promotions,
        discountAmount: tier1Discount.toNumber(),
      },
      tier2BuyXGetY: {
        promotions: tier2Promotions,
        gifts: tier2Gifts,
      },
      tier3OrderTier: {
        promotionCode: tier3PromotionCode,
        stepMinOrderValue: tier3StepMinOrderValue,
        discountPercent: tier3DiscountPercent,
        discountAmount: tier3Discount.toNumber(),
      },
      tier4ThresholdGift: {
        promotions: tier4Promotions,
        gifts: tier4Gifts,
      },
      voucher: {
        code: voucherCode,
        discountAmount: 0,
      },
      totalPromotionDiscount: tier1Discount.plus(tier3Discount).toNumber(),
    };

    return {
      tier1Discount,
      tier3Discount,
      tier2Gifts,
      tier4Gifts,
      engineSnapshot,
    };
  }

  private async getValidVoucher(
    db: DbClient,
    voucherCode: string,
    customer: { id: number; tier: { minSpend: Prisma.Decimal } } | null,
    subtotalAmount: Prisma.Decimal,
  ) {
    const promotion = await db.promotion.findUnique({
      where: { voucherCode },
      include: { minTier: true, steps: true },
    });
    if (!promotion) {
      throw serviceError(422, "PROM_VOUCHER_INVALID", "Mã voucher không hợp lệ hoặc hết hạn");
    }
    if (promotion.status !== "ACTIVE") {
      throw serviceError(422, "PROM_VOUCHER_INACTIVE", "Mã khuyến mãi không ở trạng thái hoạt động");
    }
    const now = new Date();
    if (!isWithinDateRange(promotion.startAt, promotion.endAt, now)) {
      throw serviceError(422, "PROM_VOUCHER_EXPIRED", "Mã khuyến mãi đã hết hạn sử dụng");
    }
    if (promotion.customerId !== null && promotion.customerId !== customer?.id) {
      throw serviceError(422, "PROM_VOUCHER_INVALID", "Mã voucher không hợp lệ hoặc hết hạn");
    }
    if (promotion.minTier && (!customer || customer.tier.minSpend.lessThan(promotion.minTier.minSpend))) {
      throw serviceError(422, "PROM_VOUCHER_INVALID", "Mã voucher không hợp lệ hoặc hết hạn");
    }
    if (subtotalAmount.lessThan(promotion.minOrderValue)) {
      throw serviceError(422, "PROM_MIN_ORDER_NOT_MET", "Đơn hàng chưa đạt giá trị tối thiểu để áp dụng");
    }

    const usedCount = await db.order.count({
      where: { orderPromotionId: promotion.id, status: "COMPLETED" },
    });
    if (promotion.usageLimit !== null && usedCount >= promotion.usageLimit) {
      throw serviceError(422, "PROM_USAGE_LIMIT_REACHED", "Mã khuyến mãi đã hết lượt sử dụng");
    }
    if (customer && promotion.limitPerCustomer !== null) {
      const customerUseCount = await db.order.count({
        where: {
          orderPromotionId: promotion.id,
          customerId: customer.id,
          status: "COMPLETED",
        },
      });
      if (customerUseCount >= promotion.limitPerCustomer) {
        throw serviceError(
          422,
          "PROM_CUSTOMER_LIMIT_REACHED",
          "Bạn đã sử dụng mã khuyến mãi này đủ số lần cho phép",
        );
      }
    }
    return promotion;
  }

  private async calculateEarnedPoints(db: DbClient, amount: Prisma.Decimal) {
    const setting = await db.systemSetting.findUnique({
      where: { settingKey: LOYALTY_AMOUNT_PER_POINT_KEY },
      select: { settingValue: true },
    });
    if (!setting) {
      throw serviceError(500, "CUS_POINT_CONFIG_NOT_FOUND", "Chưa cấu hình tỷ lệ tích điểm");
    }
    const amountPerPoint = new Prisma.Decimal(setting.settingValue);
    if (!amountPerPoint.isFinite() || amountPerPoint.lessThanOrEqualTo(0)) {
      throw serviceError(500, "CUS_POINT_CONFIG_INVALID", "Cấu hình tỷ lệ tích điểm không hợp lệ");
    }
    const earnedPoints = amount.div(amountPerPoint).floor();
    if (earnedPoints.greaterThan(2147483647)) {
      throw serviceError(500, "CUS_POINT_CONFIG_INVALID", "Cấu hình tỷ lệ tích điểm không hợp lệ");
    }
    return earnedPoints.toNumber();
  }

  private serializeTotals(totals: OrderTotals) {
    return {
      subtotalAmount: totals.subtotalAmount.toNumber(),
      lineDiscountAmount: totals.lineDiscountAmount.toNumber(),
      tierDiscountAmount: totals.tierDiscountAmount.toNumber(),
      orderDiscountAmount: totals.orderDiscountAmount.toNumber(),
      pointsDiscountAmount: totals.pointsDiscountAmount.toNumber(),
      totalDiscountAmount: totals.discountAmount.toNumber(),
      taxAmount: totals.taxAmount.toNumber(),
      totalAmount: totals.totalAmount.toNumber(),
    };
  }

  private orderTotalsFromRecord(order: {
    subtotalAmount: Prisma.Decimal;
    lineDiscountAmount: Prisma.Decimal;
    tierDiscountAmount: Prisma.Decimal;
    orderDiscountAmount: Prisma.Decimal;
    pointsDiscountAmount: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
  }): OrderTotals {
    return {
      subtotalAmount: order.subtotalAmount,
      lineDiscountAmount: order.lineDiscountAmount,
      tierDiscountAmount: order.tierDiscountAmount,
      orderDiscountAmount: order.orderDiscountAmount,
      pointsDiscountAmount: order.pointsDiscountAmount,
      discountAmount: order.discountAmount,
      taxAmount: order.taxAmount,
      totalAmount: order.totalAmount,
    };
  }

  createOrderCode() {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    return `HD${date}${randomBytes(4).toString("hex").toUpperCase()}`;
  }
}
