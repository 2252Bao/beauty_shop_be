import { createHash, randomInt, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import type {
  CreateReturnInput,
  CreateExchangeInput,
  RefundInput,
  RefundListQuery,
  ReturnPolicyRuleInput,
  UpdateReturnPolicyInput,
} from "./return.schema";
import { OrderService } from "../orders/order.service";

type DbClient = typeof prisma | Prisma.TransactionClient;
type ReturnReason = CreateReturnInput["returnReason"] | "MANUFACTURER_DEFECT";
type CompletePolicyRule = {
  caseCode: ReturnPolicyRuleInput["caseCode"];
  caseName: string;
  returnWindowDays: number | null;
  useTierWindow: boolean;
  requireSealed: boolean;
  approverRole: string | null;
  refundMethod: string;
};
type LoadedReturnOrder = Prisma.OrderGetPayload<{
  include: {
    customer: { include: { tier: true } };
    policy: { include: { rules: true } };
    orderDetails: { include: { batch: true; product: true } };
    orderPromotion: true;
  };
}>;

function serviceError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function money(value: Prisma.Decimal.Value) {
  return new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function returnCode() {
  return `RT${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`;
}

function ruleCode(reason: ReturnReason) {
  if (reason === "DEFECTIVE_PRODUCT" || reason === "MANUFACTURER_DEFECT") {
    return "MANUFACTURER_DEFECT";
  }
  return reason;
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function isNearExpiry(expDate: Date, completedAt: Date) {
  const daysUntilExpiry = Math.ceil((expDate.getTime() - completedAt.getTime()) / 86400000);
  return daysUntilExpiry >= 0 && daysUntilExpiry <= 30;
}

export class ReturnService {
  private readonly orderService = new OrderService();

  async createExchange(input: CreateExchangeInput, processedBy: number) {
    return prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.findFirst({
        where: { id: input.shiftId, cashierId: processedBy, status: "OPEN", closedAt: null },
        select: { id: true },
      });
      if (!shift) throw serviceError(409, "POS_SHIFT_NOT_OPEN", "Thu ngân chưa mở ca hoặc ca đã bị chốt");

      const order = await this.loadReturnOrder(tx, input.originalOrderCode);
      const reasons = new Set(input.returnItems.map(({ returnReason }) => returnReason));
      if (reasons.size !== 1) {
        throw serviceError(422, "POS_RETURN_REASON_MISMATCH", "Một lần đổi hàng chỉ áp dụng một lý do đổi trả");
      }
      const reason = input.returnItems[0].returnReason;
      if (input.returnItems.some(({ itemCondition }) => itemCondition !== "INTACT")) {
        throw serviceError(
          422,
          "POS_ITEM_CONDITION_INVALID",
          "Chỉ hàng nguyên seal/nguyên vẹn (INTACT) mới được hỗ trợ đổi hàng",
        );
      }
      const rule = this.getRule(order.policy.rules, reason);
      if (rule.refundMethod === "NONE") {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      const returnDetails = await this.validateReturnItems(tx, order, input.returnItems, reason, rule);
      const reconciliation = await this.reconcilePromotionReturn(
        tx,
        order,
        input.returnItems,
        input.returnedGifts,
      );
      const refundAmount = money(reconciliation.finalRefundAmount);
      const customerSpendReversedAt = order.customer ? new Date() : null;
      if (order.customer) {
        await this.reverseCustomerSpend(tx, order.customer.id, refundAmount);
      }
      const calculation = await this.orderService.calculateCart(tx, {
        customerCode: order.customer?.customerCode ?? null,
        voucherCode: null,
        pointsUsed: 0,
        items: input.exchangeItems.map((item) => ({ ...item, sourceLocation: "DISPLAY" as const })),
      });
      const updatedCustomer = order.customer
        ? await tx.customer.findUnique({
          where: { id: order.customer.id },
          select: { tier: { select: { returnWindowDays: true } } },
        })
        : null;
      const exchangeCreditAmount = money(
        refundAmount.lessThan(calculation.totals.totalAmount)
          ? refundAmount
          : calculation.totals.totalAmount,
      );
      const refundBalance = money(refundAmount.minus(exchangeCreditAmount));
      const exchangeReturn = await tx.returnOrder.create({
        data: {
          returnCode: returnCode(),
          originalOrderId: order.id,
          shiftId: shift.id,
          processedBy,
          policyId: order.policyId,
          returnReason: reason,
          totalRefundAmount: refundAmount,
          returnedGifts: input.returnedGifts,
          promotionReconciliation: reconciliation as never,
          exchangeCreditAmount,
          inventoryRestockedAt: new Date(),
          customerSpendReversedAt,
          status: refundBalance.greaterThan(0) ? "WAITING_FOR_REFUND" : "COMPLETED",
          refundMethod: refundBalance.greaterThan(0) ? null : "EXCHANGE_CREDIT",
          details: {
            create: returnDetails.map((item) => ({
              orderDetailId: item.orderDetailId,
              batchId: item.batchId,
              quantity: item.quantity,
              refundAmount: item.refundAmount,
              unitCost: item.unitCost,
              itemCondition: item.itemCondition,
            })),
          },
        },
      });

      for (const item of returnDetails) {
        const updatedBatch = await tx.batch.updateMany({
          where: { id: item.batchId, lockedByCheckId: null },
          data: {
            onHandQty: { increment: item.quantity },
            ...(item.itemCondition === "DAMAGED_OR_OPENED"
              ? { blockedQty: { increment: item.quantity } }
              : {}),
          },
        });
        if (updatedBatch.count !== 1) {
          throw serviceError(409, "STK_BATCH_LOCKED", "Lô đang bị khóa kiểm kho, chưa ghi nhận được hàng trả");
        }
        const batch = await tx.batch.findUniqueOrThrow({ where: { id: item.batchId } });
        await tx.stockMovement.create({
          data: {
            batchId: item.batchId,
            referenceType: "RETURN",
            referenceId: BigInt(exchangeReturn.id),
            quantityChange: item.quantity,
            balanceAfter: batch.onHandQty,
            reason: `Nhận hàng đổi ${exchangeReturn.returnCode}`,
            createdBy: processedBy,
          },
        });
      }

      if (order.customer && exchangeCreditAmount.greaterThan(0)) {
        const earned = await tx.pointHistory.aggregate({
          where: { orderId: order.id, actionType: "EARN" },
          _sum: { pointsChanged: true },
        });
        const previousReturns = await tx.returnOrder.findMany({
          where: {
            originalOrderId: order.id,
            id: { not: exchangeReturn.id },
            status: { not: "REJECTED" },
          },
          select: { totalRefundAmount: true, exchangeCreditAmount: true, pointsRevoked: true, status: true },
        });
        const previousRecognizedRefund = previousReturns.reduce(
          (sum, previous) => sum.plus(
            previous.status === "COMPLETED" ? previous.totalRefundAmount : previous.exchangeCreditAmount,
          ),
          money(0),
        );
        const previousRevoked = previousReturns.reduce((sum, previous) => sum + previous.pointsRevoked, 0);
        const earnedPoints = earned._sum.pointsChanged ?? 0;
        const recognizedTotal = money(previousRecognizedRefund.plus(exchangeCreditAmount));
        const pointsEntitledToRevoke = order.totalAmount.greaterThan(0)
          ? Math.floor(earnedPoints * Math.min(1, recognizedTotal.div(order.totalAmount).toNumber()))
          : earnedPoints;
        const pointsRevoked = Math.min(
          order.customer.rewardPoints,
          Math.max(0, pointsEntitledToRevoke - previousRevoked),
        );
        if (pointsRevoked > 0) {
          const updatedCustomer = await tx.customer.update({
            where: { id: order.customer.id },
            data: { rewardPoints: { decrement: pointsRevoked } },
            select: { rewardPoints: true },
          });
          await tx.pointHistory.create({
            data: {
              customerId: order.customer.id,
              returnId: exchangeReturn.id,
              actionType: "RETURN_REVOKE",
              pointsChanged: -pointsRevoked,
              balanceAfter: updatedCustomer.rewardPoints,
            },
          });
          await tx.returnOrder.update({
            where: { id: exchangeReturn.id },
            data: { pointsRevoked },
          });
        }
      }

      const exchangeOrder = await tx.order.create({
        data: {
          orderCode: this.orderService.createOrderCode(),
          shiftId: shift.id,
          cashierId: processedBy,
          customerId: calculation.customerId,
          policyId: order.policyId,
          exchangeReturnId: exchangeReturn.id,
          exchangeCreditAmount,
          tierReturnWindowDays: updatedCustomer?.tier.returnWindowDays ?? null,
          subtotalAmount: calculation.totals.subtotalAmount,
          lineDiscountAmount: calculation.totals.lineDiscountAmount,
          tierDiscountAmount: calculation.totals.tierDiscountAmount,
          orderDiscountAmount: calculation.totals.orderDiscountAmount,
          pointsUsed: 0,
          pointsDiscountAmount: calculation.totals.pointsDiscountAmount,
          discountAmount: calculation.totals.discountAmount,
          taxAmount: calculation.totals.taxAmount,
          totalAmount: calculation.totals.totalAmount,
          status: "WAITING_FOR_PAYMENT",
          orderDetails: {
            create: calculation.lines.map((line) => ({
              productId: line.product.id,
              batchId: line.batch.batchId,
              quantity: line.batch.quantity,
              unitPrice: line.product.retailPrice,
              costPrice: line.batch.costPrice,
              taxRate: line.product.taxRate,
              taxAmount: line.taxAmount,
              lineType: "NORMAL",
              isGift: false,
              giftTier: null,
              promotionCode: null,
              originalUnitPrice: line.product.retailPrice,
              lineDiscount: line.lineDiscount,
              tierDiscount: line.tierDiscount,
              orderDiscount: line.orderDiscount,
              pointsDiscount: line.pointsDiscount,
              lineTotal: line.lineTotal,
            })),
          },
        },
      });

      return {
        returnCode: exchangeReturn.returnCode,
        newOrderCode: exchangeOrder.orderCode,
        exchangeCreditAmount: exchangeCreditAmount.toNumber(),
        newOrderTotal: calculation.totals.totalAmount.toNumber(),
        customerMustPay: money(calculation.totals.totalAmount.minus(exchangeCreditAmount)).toNumber(),
        status: exchangeOrder.status,
        refundBalance: refundBalance.toNumber(),
        promotionReconciliation: reconciliation,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async getReturnableItems(orderCode: string) {
    const order = await prisma.order.findUnique({
      where: { orderCode },
      include: {
        customer: { include: { tier: true } },
        policy: { include: { rules: true } },
        orderDetails: {
          include: {
            product: { select: { sku: true, productName: true } },
            batch: { select: { lotCode: true, expDate: true } },
          },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!order) throw serviceError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
    if (order.status !== "COMPLETED" || !order.completedAt) {
      throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
    }

    const claimed = await this.claimedQuantities(
      prisma,
      order.orderDetails.map(({ id }) => id),
    );
    const deadlines = order.policy.rules
      .filter(({ caseCode, refundMethod }) => caseCode !== "NEAR_EXPIRY_SALE" && refundMethod !== "NONE")
      .map((rule) => addDays(
        order.completedAt!,
        rule.useTierWindow
          ? order.tierReturnWindowDays ?? order.customer?.tier.returnWindowDays ?? order.policy.maxReturnDays
          : rule.returnWindowDays ?? order.policy.maxReturnDays,
      ));
    const returnDeadline = deadlines.length
      ? new Date(Math.max(...deadlines.map((deadline) => deadline.getTime())))
      : addDays(order.completedAt, order.policy.maxReturnDays);
    const now = new Date();

    return {
      orderCode: order.orderCode,
      returnDeadline: returnDeadline.toISOString().slice(0, 10),
      items: order.orderDetails.map((detail) => {
        const alreadyReturned = claimed.get(detail.id.toString()) ?? 0;
        const remainingQuantity = Math.max(0, detail.quantity - alreadyReturned);
        const nearExpiry = isNearExpiry(detail.batch.expDate, order.completedAt!);
        const withinWindow = now <= returnDeadline;
        const returnable = remainingQuantity > 0 && withinWindow && !nearExpiry;

        return {
          orderDetailId: Number(detail.id),
          sku: detail.product.sku,
          productName: detail.product.productName,
          lotCode: detail.batch.lotCode,
          purchasedQty: detail.quantity,
          returnedQty: alreadyReturned,
          returnableQty: returnable ? remainingQuantity : 0,
          unitPaidAmount: money(detail.lineTotal.plus(detail.taxAmount).div(detail.quantity)).toNumber(),
          returnable,
          reason: returnable
            ? null
            : nearExpiry
              ? "Hàng sale cận date, không đổi trả"
              : !withinWindow
                ? "Đã quá thời hạn đổi trả"
                : "Sản phẩm đã được đổi trả đủ số lượng",
        };
      }),
    };
  }

  async createReturn(
    input: CreateReturnInput,
    processedBy: number,
    userRoles: string[],
  ) {
    return prisma.$transaction(async (tx) => {
      const shift = await tx.cashierShift.findFirst({
        where: { id: input.shiftId, cashierId: processedBy, status: "OPEN", closedAt: null },
        select: { id: true },
      });
      if (!shift) throw serviceError(409, "POS_SHIFT_NOT_OPEN", "Thu ngân chưa mở ca hoặc ca đã bị chốt");

      const order = await this.loadReturnOrder(tx, input.originalOrderCode);
      const rule = this.getRule(order.policy.rules, input.returnReason);
      if (rule.refundMethod === "NONE") {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      if (rule.refundMethod === "EXCHANGE_ONLY") {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      const details = await this.validateReturnItems(tx, order, input.items, input.returnReason, rule);
      const reconciliation = await this.reconcilePromotionReturn(tx, order, input.items, input.returnedGifts);
      const requiresApproval = input.returnReason === "CHANGE_OF_MIND"
        || (rule.approverRole !== null && !userRoles.includes(rule.approverRole));
      const status = requiresApproval ? "WAITING_APPROVAL" : "WAITING_FOR_REFUND";
      const refundAmount = money(reconciliation.finalRefundAmount);
      const record = await tx.returnOrder.create({
        data: {
          returnCode: returnCode(),
          originalOrderId: order.id,
          shiftId: shift.id,
          processedBy,
          policyId: order.policyId,
          returnReason: input.returnReason,
          totalRefundAmount: refundAmount,
          returnedGifts: input.returnedGifts,
          promotionReconciliation: reconciliation as never,
          status,
          details: {
            create: details.map((item) => ({
              orderDetailId: item.orderDetailId,
              batchId: item.batchId,
              quantity: item.quantity,
              refundAmount: item.refundAmount,
              unitCost: item.unitCost,
              itemCondition: item.itemCondition,
            })),
          },
        },
        select: {
          id: true,
          returnCode: true,
          status: true,
          totalRefundAmount: true,
          returnReason: true,
        },
      });

      return {
        returnCode: record.returnCode,
        originalOrderCode: input.originalOrderCode,
        status: record.status,
        returnReason: record.returnReason,
        totalRefundAmount: record.totalRefundAmount.toNumber(),
        promotionReconciliation: reconciliation,
        requiresApproval,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async list(query: RefundListQuery) {
    const where: Prisma.ReturnOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.fromDate || query.toDate
        ? { createdAt: { ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
          ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}) } }
        : {}),
      ...(query.keyword
        ? {
          OR: [
            { returnCode: { contains: query.keyword, mode: "insensitive" } },
            { originalOrder: { orderCode: { contains: query.keyword, mode: "insensitive" } } },
            { originalOrder: { customer: { fullName: { contains: query.keyword, mode: "insensitive" } } } },
            { originalOrder: { customer: { phoneNumber: { contains: query.keyword } } } },
          ],
        }
        : {}),
    };
    const [items, totalItems] = await Promise.all([
      prisma.returnOrder.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: "desc" },
        include: {
          originalOrder: {
            select: {
              orderCode: true,
              customer: { select: { fullName: true, phoneNumber: true } },
            },
          },
        },
      }),
      prisma.returnOrder.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        returnCode: item.returnCode,
        originalOrderCode: item.originalOrder.orderCode,
        customer: item.originalOrder.customer,
        returnReason: item.returnReason,
        totalRefundAmount: item.totalRefundAmount.toNumber(),
        exchangeCreditAmount: item.exchangeCreditAmount.toNumber(),
        refundBalance: item.status === "WAITING_FOR_REFUND"
          ? money(item.totalRefundAmount.minus(item.exchangeCreditAmount)).toNumber()
          : 0,
        status: item.status,
        returnedGifts: item.returnedGifts,
        promotionReconciliation: item.promotionReconciliation,
        createdAt: item.createdAt,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async getByCode(code: string) {
    const item = await prisma.returnOrder.findUnique({
      where: { returnCode: code },
      include: {
        originalOrder: { select: { orderCode: true } },
        details: {
          include: {
            orderDetail: {
              include: {
                product: { select: { sku: true, productName: true } },
                batch: { select: { lotCode: true } },
              },
            },
          },
        },
      },
    });
    if (!item) throw serviceError(404, "POS_RETURN_NOT_FOUND", "Không tìm thấy phiếu đổi trả");
    return {
      returnCode: item.returnCode,
      originalOrderCode: item.originalOrder.orderCode,
      returnReason: item.returnReason,
      status: item.status,
      totalRefundAmount: item.totalRefundAmount.toNumber(),
      returnedValue: item.totalRefundAmount.toNumber(),
      exchangeCreditAmount: item.exchangeCreditAmount.toNumber(),
      refundBalance: item.status === "WAITING_FOR_REFUND"
        ? money(item.totalRefundAmount.minus(item.exchangeCreditAmount)).toNumber()
        : 0,
      refundMethod: item.refundMethod,
      pointsRevoked: item.pointsRevoked,
      returnedGifts: item.returnedGifts,
      promotionReconciliation: item.promotionReconciliation,
      createdAt: item.createdAt,
      items: item.details.map((detail) => ({
        orderDetailId: Number(detail.orderDetailId),
        sku: detail.orderDetail.product.sku,
        productName: detail.orderDetail.product.productName,
        lotCode: detail.orderDetail.batch.lotCode,
        quantity: detail.quantity,
        itemCondition: detail.itemCondition,
      })),
    };
  }

  async decide(
    code: string,
    decision: "APPROVE" | "REJECT",
    note: string | undefined,
    approvedBy: number,
  ) {
    return prisma.$transaction(async (tx) => {
      const item = await tx.returnOrder.findUnique({
        where: { returnCode: code },
        include: {
          originalOrder: {
            include: {
              customer: { include: { tier: true } },
              policy: { include: { rules: true } },
              orderPromotion: true,
              orderDetails: { include: { batch: true, product: true } },
            },
          },
          details: true,
        },
      });
      if (!item) throw serviceError(404, "POS_RETURN_NOT_FOUND", "Không tìm thấy phiếu đổi trả");
      if (item.status !== "WAITING_APPROVAL") {
        throw serviceError(409, "POS_RETURN_NOT_PENDING_APPROVAL", "Phiếu đổi trả không còn chờ duyệt");
      }

      const status = decision === "APPROVE" ? "WAITING_FOR_REFUND" : "REJECTED";
      await tx.returnOrder.update({
        where: { id: item.id },
        data: {
          status,
          approvedBy,
          approvedAt: new Date(),
          rejectReason: decision === "REJECT" ? (note ?? "Không được phê duyệt") : null,
        },
      });
      if (decision === "APPROVE") {
        const reconcileItems = item.details.map((detail) => ({
          orderDetailId: Number(detail.orderDetailId),
          quantity: detail.quantity,
          itemCondition: detail.itemCondition as "INTACT" | "DAMAGED_OR_OPENED",
        }));
        const reconciliation = await this.reconcilePromotionReturn(
          tx,
          item.originalOrder,
          reconcileItems,
          [],
        );
        if (reconciliation.voucherRestored && item.originalOrder.orderPromotionId) {
          const promotion = await tx.promotion.findUnique({
            where: { id: item.originalOrder.orderPromotionId },
            select: { id: true, status: true, endAt: true },
          });
          if (promotion?.status === "ACTIVE" && new Date() <= promotion.endAt) {
            await tx.order.update({
              where: { id: item.originalOrderId },
              data: { orderPromotionId: null },
            });
          }
        }
        await tx.returnOrder.update({
          where: { id: item.id },
          data: {
            promotionReconciliation: reconciliation as never,
          },
        });
      }
      return { returnCode: item.returnCode, status };
    });
  }

  async requestRefundOtp(code: string, requestedBy: number) {
    const item = await prisma.returnOrder.findUnique({
      where: { returnCode: code },
      include: { policy: true },
    });
    if (!item) throw serviceError(404, "POS_RETURN_NOT_FOUND", "Không tìm thấy phiếu đổi trả");
    if (item.status !== "WAITING_FOR_REFUND") {
      if (item.status === "COMPLETED") {
        throw serviceError(409, "POS_RETURN_ALREADY_REFUNDED", "Phiếu trả đã được hoàn tiền");
      }
      throw serviceError(409, "POS_RETURN_NOT_READY_FOR_REFUND", "Phiếu đổi trả chưa sẵn sàng hoàn tiền");
    }
    if (item.processedBy !== requestedBy) {
      throw serviceError(403, "AUTH_FORBIDDEN", "Chỉ thu ngân xử lý phiếu mới được yêu cầu OTP");
    }
    const policy = item.policy ?? await prisma.returnPolicy.findFirst({
      where: { isDefault: true, status: "ACTIVE" },
    });
    if (!policy) throw serviceError(500, "POS_RETURN_POLICY_NOT_CONFIGURED", "Chưa cấu hình chính sách đổi trả mặc định");
    const refundAmount = money(item.totalRefundAmount.minus(item.exchangeCreditAmount));
    if (!refundAmount.greaterThan(policy.refundOtpThreshold)) {
      throw serviceError(422, "POS_OTP_NOT_REQUIRED", "Số tiền hoàn không cần xác thực OTP");
    }
    if (process.env.NODE_ENV !== "development") {
      throw serviceError(503, "POS_OTP_NOT_CONFIGURED", "Dịch vụ OTP chưa được cấu hình");
    }
    const otp = randomInt(0, 1000000).toString().padStart(6, "0");
    await prisma.returnOrder.update({
      where: { id: item.id },
      data: {
        refundOtpHash: this.hashOtp(code, otp),
        refundOtpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        refundOtpAttempts: 0,
      },
    });
    console.info(`[development OTP] returnCode=${code} otp=${otp}`);
    return { returnCode: code, expiresInSeconds: 300 };
  }

  async refund(code: string, input: RefundInput, processedBy: number) {
    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.returnOrder.findUnique({
        where: { returnCode: code },
        include: {
          originalOrder: {
            include: {
              customer: true,
              orderDetails: { include: { product: true, batch: true } },
            },
          },
          details: true,
          policy: true,
          shift: true,
        },
      });
      if (!item) throw serviceError(404, "POS_RETURN_NOT_FOUND", "Không tìm thấy phiếu đổi trả");
      if (item.status !== "WAITING_FOR_REFUND") {
        if (item.status === "COMPLETED") {
          throw serviceError(409, "POS_RETURN_ALREADY_REFUNDED", "Phiếu trả đã được hoàn tiền");
        }
        throw serviceError(409, "POS_RETURN_NOT_READY_FOR_REFUND", "Phiếu đổi trả chưa sẵn sàng hoàn tiền");
      }
      if (item.processedBy !== processedBy || item.shift.status !== "OPEN") {
        throw serviceError(409, "POS_SHIFT_NOT_OPEN", "Chỉ thu ngân đang xử lý trong ca mở mới được hoàn tiền");
      }

      const policy = item.policy ?? await tx.returnPolicy.findFirst({
        where: { isDefault: true, status: "ACTIVE" },
      });
      if (!policy) throw serviceError(500, "POS_RETURN_POLICY_NOT_CONFIGURED", "Chưa cấu hình chính sách đổi trả mặc định");

      const rule = item.policyId
        ? await tx.returnPolicyRule.findUnique({
          where: { policyId_caseCode: { policyId: item.policyId, caseCode: ruleCode(item.returnReason as ReturnReason) } },
        })
        : null;
      if (rule?.refundMethod === "EXCHANGE_ONLY") {
        throw serviceError(422, "POS_REFUND_NOT_ALLOWED", "Chính sách chỉ cho đổi hàng, không hoàn tiền");
      }
      if (rule?.refundMethod === "NONE") {
        throw serviceError(422, "POS_REFUND_NOT_ALLOWED", "Chính sách chỉ cho đổi hàng, không hoàn tiền");
      }

      let giftDeduction = money(0);
      const returnedGifts = Array.isArray(item.returnedGifts)
        ? item.returnedGifts as Array<{ sku: string; quantity: number; condition: "INTACT" | "DAMAGED" | "NOT_RETURNED" }>
        : [];
      for (const gift of returnedGifts) {
        const giftDetail = item.originalOrder.orderDetails.find((detail) =>
          detail.isGift && detail.product.sku === gift.sku);
        if (!giftDetail) continue;
        if (gift.condition === "INTACT") {
          const updatedBatch = await tx.batch.updateMany({
            where: { id: giftDetail.batchId, lockedByCheckId: null },
            data: { onHandQty: { increment: gift.quantity } },
          });
          if (updatedBatch.count === 1) {
            const batch = await tx.batch.findUniqueOrThrow({ where: { id: giftDetail.batchId } });
            await tx.stockMovement.create({
              data: {
                batchId: giftDetail.batchId,
                referenceType: "RETURN_GIFT",
                referenceId: BigInt(item.id),
                quantityChange: gift.quantity,
                balanceAfter: batch.onHandQty,
                reason: `Nhận lại quà nguyên vẹn ${item.returnCode}`,
                createdBy: processedBy,
              },
            });
          }
        } else {
          giftDeduction = giftDeduction.plus(giftDetail.originalUnitPrice.mul(gift.quantity));
        }
      }
      const refundAmount = money(
        item.totalRefundAmount.minus(item.exchangeCreditAmount).minus(giftDeduction).greaterThan(0)
          ? item.totalRefundAmount.minus(item.exchangeCreditAmount).minus(giftDeduction)
          : 0,
      );
      if (refundAmount.lessThanOrEqualTo(0)) {
        throw serviceError(409, "POS_RETURN_NO_REFUND_BALANCE", "Phiếu đổi trả không còn số dư cần hoàn tiền");
      }
      const otpRequired = refundAmount.greaterThan(policy.refundOtpThreshold);
      if (otpRequired) {
        if (!input.managerOtp) {
          return { otpRequired: true as const };
        }
        const valid = input.managerOtp
          && item.refundOtpHash
          && item.refundOtpExpiresAt
          && item.refundOtpExpiresAt > new Date()
          && item.refundOtpAttempts < 5
          && item.refundOtpHash === this.hashOtp(code, input.managerOtp);
        if (!valid) {
          await tx.returnOrder.update({
            where: { id: item.id },
            data: { refundOtpAttempts: { increment: 1 } },
          });
          return { otpInvalid: true as const };
        }
      }

      if (!item.inventoryRestockedAt) {
        for (const detail of item.details) {
          const updatedBatch = await tx.batch.updateMany({
            where: { id: detail.batchId, lockedByCheckId: null },
            data: {
              onHandQty: { increment: detail.quantity },
              ...(detail.itemCondition === "DAMAGED_OR_OPENED"
                ? { blockedQty: { increment: detail.quantity } }
                : {}),
            },
          });
          if (updatedBatch.count !== 1) {
            throw serviceError(409, "STK_BATCH_LOCKED", "Lô đang bị khóa kiểm kho, chưa ghi nhận được hàng trả");
          }
          const batch = await tx.batch.findUniqueOrThrow({ where: { id: detail.batchId } });
          await tx.stockMovement.create({
            data: {
              batchId: detail.batchId,
              referenceType: "RETURN",
              referenceId: BigInt(item.id),
              quantityChange: detail.quantity,
              balanceAfter: batch.onHandQty,
              reason: `Nhận hàng hoàn trả ${item.returnCode}`,
              createdBy: processedBy,
            },
          });
        }
      }

      let pointsRevoked = 0;
      const customer = item.originalOrder.customer;
      if (customer) {
        const earned = await tx.pointHistory.aggregate({
          where: { orderId: item.originalOrderId, actionType: "EARN" },
          _sum: { pointsChanged: true },
        });
        const previousReturns = await tx.returnOrder.findMany({
          where: {
            originalOrderId: item.originalOrderId,
            id: { not: item.id },
            status: { not: "REJECTED" },
          },
          select: { totalRefundAmount: true, exchangeCreditAmount: true, pointsRevoked: true, status: true },
        });
        const previousRecognizedRefund = previousReturns.reduce(
          (sum, previous) => sum.plus(
            previous.status === "COMPLETED" ? previous.totalRefundAmount : previous.exchangeCreditAmount,
          ),
          money(0),
        );
        const previousRevoked = previousReturns.reduce((sum, previous) => sum + previous.pointsRevoked, 0)
          + item.pointsRevoked;
        const refundedTotal = money(previousRecognizedRefund.plus(item.totalRefundAmount));
        const earnedTotal = earned._sum.pointsChanged ?? 0;
        const entitledToRevoke = item.originalOrder.totalAmount.greaterThan(0)
          ? Math.floor(earnedTotal * Math.min(1, refundedTotal.div(item.originalOrder.totalAmount).toNumber()))
          : earnedTotal;
        const desiredAdditional = Math.max(0, entitledToRevoke - previousRevoked);
        const additionalPointsRevoked = Math.min(customer.rewardPoints, desiredAdditional);
        pointsRevoked = item.pointsRevoked + additionalPointsRevoked;
        if (additionalPointsRevoked > 0) {
          const updatedCustomer = await tx.customer.update({
            where: { id: customer.id },
            data: { rewardPoints: { decrement: additionalPointsRevoked } },
            select: { rewardPoints: true },
          });
          await tx.pointHistory.create({
            data: {
              customerId: customer.id,
              returnId: item.id,
              actionType: "RETURN_REVOKE",
              pointsChanged: -additionalPointsRevoked,
              balanceAfter: updatedCustomer.rewardPoints,
            },
          });
        }
      }

      const updatedReturn = await tx.returnOrder.update({
        where: { id: item.id },
        data: {
          status: "COMPLETED",
          refundMethod: input.refundMethod,
          pointsRevoked,
          promotionReconciliation: {
            ...((item.promotionReconciliation && typeof item.promotionReconciliation === "object"
              ? item.promotionReconciliation
              : {}) as Record<string, unknown>),
            reclaimedGifts: returnedGifts.map((gift) => ({
              sku: gift.sku,
              quantity: gift.quantity,
              condition: gift.condition,
              restocked: gift.condition === "INTACT",
            })),
            giftDeductionAmount: giftDeduction.toNumber(),
            finalRefundAmount: refundAmount.toNumber(),
          } as never,
          inventoryRestockedAt: item.inventoryRestockedAt ?? new Date(),
          ...(item.customerSpendReversedAt
            ? {}
            : item.originalOrder.customer
              ? { customerSpendReversedAt: new Date() }
              : {}),
          refundOtpHash: null,
          refundOtpExpiresAt: null,
        },
      });
      if (!item.customerSpendReversedAt && item.originalOrder.customer) {
        await this.reverseCustomerSpend(tx, item.originalOrder.customer.id, item.totalRefundAmount);
      }
      if (input.refundMethod === "CASH") {
        const shift = await tx.cashierShift.findUniqueOrThrow({
          where: { id: item.shiftId },
          select: { openingCash: true },
        });
        const sales = await tx.order.aggregate({
          where: { shiftId: item.shiftId, status: "COMPLETED", paymentMethod: "CASH" },
          _sum: { totalAmount: true, exchangeCreditAmount: true },
        });
        const movements = await tx.cashMovement.findMany({
          where: { shiftId: item.shiftId },
          select: { type: true, returnId: true, amount: true },
        });
        const cashIn = movements.filter(({ type }) => type === "CASH_IN")
          .reduce((sum, movement) => sum.plus(movement.amount), money(0));
        const cashOut = movements.filter(({ type, returnId }) => type === "CASH_OUT" && returnId === null)
          .reduce((sum, movement) => sum.plus(movement.amount), money(0));
        const cashRefunds = movements.filter(({ type, returnId }) => type === "CASH_OUT" && returnId !== null)
          .reduce((sum, movement) => sum.plus(movement.amount), money(0));
        const cashSales = money(
          (sales._sum.totalAmount ?? money(0)).minus(sales._sum.exchangeCreditAmount ?? money(0)),
        );
        const availableCash = money(
          shift.openingCash.plus(cashSales).plus(cashIn).minus(cashOut).minus(cashRefunds),
        );
        if (availableCash.lessThan(refundAmount)) {
          throw serviceError(422, "POS_SHIFT_CASH_NOT_ENOUGH", "Tiền mặt trong ca không đủ để hoàn");
        }
        await tx.cashMovement.create({
          data: {
            shiftId: item.shiftId,
            createdBy: processedBy,
            returnId: item.id,
            type: "CASH_OUT",
            amount: refundAmount,
            reason: `Hoàn tiền phiếu ${item.returnCode}`,
          },
        });
      }

      return {
        otpRequired: false as const,
        otpInvalid: false as const,
        returnCode: updatedReturn.returnCode,
        status: updatedReturn.status,
        refundMethod: updatedReturn.refundMethod,
        totalRefundAmount: refundAmount.toNumber(),
        pointsRevoked,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("otpRequired" in result && result.otpRequired) {
      throw serviceError(422, "POS_OTP_REQUIRED", "Giao dịch hoàn tiền cần mã OTP của quản lý");
    }
    if ("otpInvalid" in result && result.otpInvalid) {
      throw serviceError(422, "POS_OTP_INVALID", "Mã OTP không hợp lệ hoặc đã hết hạn");
    }
    return result;
  }

  async getPolicy() {
    const policy = await prisma.returnPolicy.findFirst({
      where: { isDefault: true, status: "ACTIVE" },
      include: { rules: { orderBy: { caseCode: "asc" } } },
    });
    if (!policy) throw serviceError(500, "POS_RETURN_POLICY_NOT_CONFIGURED", "Chưa cấu hình chính sách đổi trả mặc định");
    return this.policyResponse(policy);
  }

  async updatePolicy(input: UpdateReturnPolicyInput) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.returnPolicy.findFirst({
        where: { isDefault: true, status: "ACTIVE" },
        include: { rules: true },
      });
      if (!current) throw serviceError(500, "POS_RETURN_POLICY_NOT_CONFIGURED", "Chưa cấu hình chính sách đổi trả mặc định");

      const currentRules = new Map(current.rules.map((rule) => [rule.caseCode, rule]));
      const resolved = new Map<string, CompletePolicyRule>();
      for (const rule of input.policies) {
        const existing = currentRules.get(rule.caseCode);
        if (!existing) {
          throw serviceError(422, "POS_POLICY_INVALID", "Chính sách đổi trả không hợp lệ");
        }
        resolved.set(rule.caseCode, {
          caseCode: rule.caseCode,
          caseName: rule.caseName ?? existing.caseName,
          returnWindowDays: rule.returnWindowDays === undefined
            ? existing.returnWindowDays
            : rule.returnWindowDays,
          useTierWindow: rule.useTierWindow ?? existing.useTierWindow,
          requireSealed: rule.requireSealed ?? existing.requireSealed,
          approverRole: rule.approverRole === undefined ? existing.approverRole : rule.approverRole,
          refundMethod: rule.refundMethod,
        });
      }

      const defect = resolved.get("MANUFACTURER_DEFECT") ?? currentRules.get("MANUFACTURER_DEFECT");
      const allergy = resolved.get("SKIN_ALLERGY") ?? currentRules.get("SKIN_ALLERGY");
      if (!defect || !allergy) {
        throw serviceError(422, "POS_POLICY_INVALID", "Chính sách đổi trả không hợp lệ");
      }
      const defectRule: CompletePolicyRule = {
        caseCode: "MANUFACTURER_DEFECT",
        caseName: defect.caseName,
        returnWindowDays: defect.returnWindowDays,
        useTierWindow: defect.useTierWindow,
        requireSealed: defect.requireSealed,
        approverRole: defect.approverRole,
        refundMethod: defect.refundMethod,
      };
      const allergyRule: CompletePolicyRule = {
        caseCode: "SKIN_ALLERGY",
        caseName: allergy.caseName,
        returnWindowDays: allergy.returnWindowDays,
        useTierWindow: allergy.useTierWindow,
        requireSealed: allergy.requireSealed,
        approverRole: allergy.approverRole,
        refundMethod: allergy.refundMethod,
      };
      const defectChanged = input.policies.some(({ caseCode }) => caseCode === "MANUFACTURER_DEFECT");
      const allergyChanged = input.policies.some(({ caseCode }) => caseCode === "SKIN_ALLERGY");
      const policyFieldsMatch = defectRule.returnWindowDays === allergyRule.returnWindowDays
        && defectRule.useTierWindow === allergyRule.useTierWindow
        && defectRule.requireSealed === allergyRule.requireSealed
        && defectRule.approverRole === allergyRule.approverRole
        && defectRule.refundMethod === allergyRule.refundMethod;
      if (!policyFieldsMatch && defectChanged !== allergyChanged) {
        const source = defectChanged ? defectRule : allergyRule;
        const targetCode = defectChanged ? "SKIN_ALLERGY" : "MANUFACTURER_DEFECT";
        resolved.set(targetCode, {
          ...source,
          caseCode: targetCode,
          caseName: targetCode === "SKIN_ALLERGY" ? allergyRule.caseName : defectRule.caseName,
        });
      } else if (!policyFieldsMatch) {
        throw serviceError(
          422,
          "POS_POLICY_INVALID",
          "Chính sách kích ứng da phải giống chính sách lỗi từ nhà sản xuất",
        );
      }

      const allRules: CompletePolicyRule[] = ["MANUFACTURER_DEFECT", "SKIN_ALLERGY", "CHANGE_OF_MIND", "NEAR_EXPIRY_SALE"]
        .map((caseCode) => resolved.get(caseCode) ?? currentRules.get(caseCode))
        .filter((rule): rule is CompletePolicyRule => rule !== undefined);
      if (allRules.length !== 4) {
        throw serviceError(422, "POS_POLICY_INVALID", "Chính sách đổi trả không hợp lệ");
      }
      if (allRules.some((rule) => rule.useTierWindow && rule.returnWindowDays !== null)) {
        throw serviceError(422, "POS_POLICY_INVALID", "Thời hạn theo hạng không được khai báo số ngày cố định");
      }

      await tx.returnPolicy.update({
        where: { id: current.id },
        data: { isDefault: false, status: "INACTIVE" },
      });
      const maxReturnDays = Math.max(
        0,
        ...allRules
          .filter((rule) => !rule.useTierWindow && rule.returnWindowDays !== null)
          .map(({ returnWindowDays }) => returnWindowDays ?? 0),
      );
      const policy = await tx.returnPolicy.create({
        data: {
          policyName: `Chính sách đổi trả ${new Date().toISOString()}`,
          maxReturnDays,
          refundOtpThreshold: new Prisma.Decimal(input.refundOtpThreshold),
          isDefault: true,
          status: "ACTIVE",
          rules: {
            create: allRules.map((rule) => this.policyRuleData(rule)),
          },
        },
        include: { rules: { orderBy: { caseCode: "asc" } } },
      });
      return { refundOtpThreshold: policy.refundOtpThreshold.toNumber() };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async loadReturnOrder(db: DbClient, orderCode: string) {
    const order = await db.order.findUnique({
      where: { orderCode },
      include: {
        customer: { include: { tier: true } },
        policy: { include: { rules: true } },
        orderPromotion: true,
        orderDetails: {
          include: { batch: true, product: true },
        },
      },
    });
    if (!order) throw serviceError(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
    if (order.status !== "COMPLETED" || !order.completedAt) {
      throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
    }
    return order;
  }

  private async reconcilePromotionReturn(
    db: DbClient,
    order: LoadedReturnOrder,
    items: Array<{ orderDetailId: number; quantity: number; itemCondition: "INTACT" | "DAMAGED_OR_OPENED" }>,
    returnedGifts: Array<{ sku: string; quantity: number; condition: "INTACT" | "DAMAGED" | "NOT_RETURNED" }> = [],
  ) {
    const totalOriginalQuantity = order.orderDetails
      .filter((detail) => !detail.isGift)
      .reduce((sum, detail) => sum + detail.quantity, 0);
    const claimed = await this.claimedQuantities(
      db,
      order.orderDetails.map((detail) => detail.id),
    );
    const returningNow = new Map(items.map((item) => [String(item.orderDetailId), item.quantity]));
    const retainedBySku = new Map<string, { sku: string; quantity: number; sourceLocation: "DISPLAY" | "WAREHOUSE" }>();
    let claimedQuantityNow = 0;
    for (const detail of order.orderDetails) {
      if (detail.isGift) continue;
      const id = detail.id.toString();
      const alreadyClaimed = claimed.get(id) ?? 0;
      const nowReturning = returningNow.get(id) ?? 0;
      claimedQuantityNow += alreadyClaimed + nowReturning;
      const retainedQty = Math.max(0, detail.quantity - alreadyClaimed - nowReturning);
      if (retainedQty <= 0) continue;
      const sku = detail.product.sku;
      const existing = retainedBySku.get(sku);
      if (existing) existing.quantity += retainedQty;
      else retainedBySku.set(sku, {
        sku,
        quantity: retainedQty,
        sourceLocation: detail.sourceLocation === "WAREHOUSE" ? "WAREHOUSE" : "DISPLAY",
      });
    }

    const originalPaidAmount = money(
      order.amountReceived?.greaterThan(0)
        ? order.amountReceived
        : order.totalAmount.minus(order.exchangeCreditAmount),
    );
    let retainedItemsPayable = money(0);
    let voucherRestored = false;

    if (retainedBySku.size === 0) {
      retainedItemsPayable = money(0);
    } else {
      const snapshot = order.promotionSnapshot as
        | { voucher?: { code?: string | null } }
        | null;
      let voucherCode = snapshot?.voucher?.code ?? order.orderPromotion?.voucherCode ?? null;
      try {
        const retainedCalculation = await this.orderService.calculateCart(db, {
          customerCode: order.customer?.customerCode ?? null,
          voucherCode,
          pointsUsed: order.pointsUsed,
          items: [...retainedBySku.values()],
        });
        retainedItemsPayable = retainedCalculation.totals.totalAmount;
      } catch (error) {
        const errorCode = (error as { errorCode?: string }).errorCode;
        if (["PROM_MIN_ORDER_NOT_MET", "PROM_VOUCHER_INVALID", "PROM_VOUCHER_INACTIVE", "PROM_VOUCHER_EXPIRED"].includes(errorCode ?? "")) {
          voucherRestored = true;
          voucherCode = null;
          const retainedCalculation = await this.orderService.calculateCart(db, {
            customerCode: order.customer?.customerCode ?? null,
            voucherCode: null,
            pointsUsed: order.pointsUsed,
            items: [...retainedBySku.values()],
          });
          retainedItemsPayable = retainedCalculation.totals.totalAmount;
        } else {
          throw error;
        }
      }
    }

    if (retainedBySku.size === 0) voucherRestored = true;

    let giftDeduction = money(0);
    const reclaimedGifts: Array<{ sku: string; quantity: number; condition: string; restocked: boolean }> = [];
    for (const gift of returnedGifts) {
      const product = await db.product.findUnique({
        where: { sku: gift.sku },
        select: { retailPrice: true },
      });
      if (gift.condition === "INTACT") {
        reclaimedGifts.push({ sku: gift.sku, quantity: gift.quantity, condition: gift.condition, restocked: false });
        continue;
      }
      if (product) giftDeduction = giftDeduction.plus(product.retailPrice.mul(gift.quantity));
      reclaimedGifts.push({ sku: gift.sku, quantity: gift.quantity, condition: gift.condition, restocked: false });
    }

    let finalRefundAmount = money(originalPaidAmount.minus(retainedItemsPayable).minus(giftDeduction));
    if (finalRefundAmount.lessThan(0)) finalRefundAmount = money(0);

    return {
      originalPaidAmount: originalPaidAmount.toNumber(),
      retainedItemsPayable: retainedItemsPayable.toNumber(),
      voucherRestored,
      reclaimedGifts,
      giftDeductionAmount: giftDeduction.toNumber(),
      finalRefundAmount: finalRefundAmount.toNumber(),
    };
  }

  private async validateReturnItems(
    db: DbClient,
    order: LoadedReturnOrder,
    items: Array<{
      orderDetailId: number;
      quantity: number;
      itemCondition: "INTACT" | "DAMAGED_OR_OPENED";
    }>,
    reason: ReturnReason,
    rule: { returnWindowDays: number | null; useTierWindow: boolean; requireSealed: boolean; refundMethod: string },
  ) {
    const ids = items.map(({ orderDetailId }) => BigInt(orderDetailId));
    if (new Set(ids.map(String)).size !== ids.length) {
      throw serviceError(422, "POS_RETURN_ITEMS_DUPLICATED", "Mỗi sản phẩm chỉ được khai báo một lần");
    }
    const orderDetails = new Map(order.orderDetails.map((detail) => [detail.id.toString(), detail]));
    const claimed = await this.claimedQuantities(db, ids);
    const details = [];

    for (const item of items) {
      const detail = orderDetails.get(String(item.orderDetailId));
      if (!detail) {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Sản phẩm không thuộc đơn hàng gốc");
      }
      if (detail.batch.lockedByCheckId !== null) {
        throw serviceError(409, "STK_BATCH_LOCKED", "Lô đang bị khóa kiểm kho, chưa ghi nhận được hàng trả");
      }
      if (isNearExpiry(detail.batch.expDate, order.completedAt!)) {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      const days = rule.useTierWindow
        ? order.tierReturnWindowDays ?? order.customer?.tier.returnWindowDays ?? order.policy.maxReturnDays
        : rule.returnWindowDays ?? order.policy.maxReturnDays;
      if (new Date() > addDays(order.completedAt!, days)) {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      if (rule.requireSealed && item.itemCondition !== "INTACT") {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      const alreadyClaimed = claimed.get(detail.id.toString()) ?? 0;
      if (item.quantity > detail.quantity - alreadyClaimed) {
        throw serviceError(422, "POS_RETURN_POLICY_VIOLATED", "Vi phạm chính sách đổi trả");
      }
      const refundPerUnit = detail.lineTotal.plus(detail.taxAmount).div(detail.quantity);
      details.push({
        orderDetailId: detail.id,
        batchId: detail.batchId,
        quantity: item.quantity,
        refundAmount: money(refundPerUnit.mul(item.quantity)),
        unitCost: detail.costPrice,
        itemCondition: item.itemCondition,
      });
    }
    return details;
  }

  private async claimedQuantities(db: DbClient, orderDetailIds: bigint[]) {
    if (orderDetailIds.length === 0) return new Map<string, number>();
    const existing = await db.returnOrderDetail.findMany({
      where: {
        orderDetailId: { in: orderDetailIds },
        returnOrder: { status: { not: "REJECTED" } },
      },
      select: { orderDetailId: true, quantity: true },
    });
    const claimed = new Map<string, number>();
    for (const detail of existing) {
      const id = detail.orderDetailId.toString();
      claimed.set(id, (claimed.get(id) ?? 0) + detail.quantity);
    }
    return claimed;
  }

  private getRule(
    rules: Array<{ caseCode: string; returnWindowDays: number | null; useTierWindow: boolean; requireSealed: boolean; approverRole: string | null; refundMethod: string }>,
    reason: ReturnReason,
  ) {
    const rule = rules.find(({ caseCode }) => caseCode === ruleCode(reason));
    if (!rule) throw serviceError(500, "POS_RETURN_POLICY_INCOMPLETE", "Chưa cấu hình chính sách cho trường hợp đổi trả");
    return rule;
  }

  private async reverseCustomerSpend(db: DbClient, customerId: number, amount: Prisma.Decimal) {
    const customer = await db.customer.findUnique({
      where: { id: customerId },
      select: { totalSpent: true, tierId: true },
    });
    if (!customer) return;
    const amountToReverse = customer.totalSpent.lessThan(amount) ? customer.totalSpent : amount;
    const updated = await db.customer.update({
      where: { id: customerId },
      data: { totalSpent: { decrement: amountToReverse } },
      select: { totalSpent: true, tierId: true },
    });
    const nextTier = await db.customerTier.findFirst({
      where: { minSpend: { lte: updated.totalSpent } },
      orderBy: { minSpend: "desc" },
      select: { id: true },
    });
    if (nextTier && nextTier.id !== updated.tierId) {
      await db.customer.update({
        where: { id: customerId },
        data: { tierId: nextTier.id },
      });
    }
  }

  private hashOtp(code: string, otp: string) {
    return createHash("sha256").update(`${code}:${otp}`).digest("hex");
  }

  private policyRuleData(rule: CompletePolicyRule) {
    return {
      caseCode: rule.caseCode,
      caseName: rule.caseName,
      returnWindowDays: rule.returnWindowDays,
      useTierWindow: rule.useTierWindow,
      requireSealed: rule.requireSealed,
      approverRole: rule.approverRole,
      refundMethod: rule.refundMethod,
    };
  }

  private policyResponse(policy: {
    refundOtpThreshold: Prisma.Decimal;
    rules: Array<{
      caseCode: string;
      caseName: string;
      returnWindowDays: number | null;
      useTierWindow: boolean;
      requireSealed: boolean;
      approverRole: string | null;
      refundMethod: string;
    }>;
  }) {
    return {
      refundOtpThreshold: policy.refundOtpThreshold.toNumber(),
      policies: policy.rules.map((rule) => ({ ...rule })),
    };
  }
}
