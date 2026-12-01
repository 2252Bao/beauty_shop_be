import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { PromotionInput } from "./promotion.schema";

function error(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function toDto(promotion: any) {
  return {
    promotionId: promotion.id,
    promotionName: promotion.promotionName,
    description: promotion.description,
    promotionType: promotion.promotionType,
    status: promotion.status,
    voucherCode: promotion.voucherCode,
    customerCode: promotion.customer?.customerCode ?? null,
    applyScope: promotion.applyScope,
    discountType: promotion.discountType,
    discountValue: promotion.discountValue ? promotion.discountValue.toNumber() : null,
    maxDiscountAmount: promotion.maxDiscountAmount ? promotion.maxDiscountAmount.toNumber() : null,
    minOrderValue: promotion.minOrderValue.toNumber(),
    minTierCode: promotion.minTier?.tierCode ?? null,
    startAt: promotion.startAt,
    endAt: promotion.endAt,
    usageLimit: promotion.usageLimit,
    limitPerCustomer: promotion.limitPerCustomer,
    maxQuantity: promotion.maxQuantity,
    promotionTier: promotion.promotionTier,
    thresholdAmount: promotion.thresholdAmount ? promotion.thresholdAmount.toNumber() : null,
    buySku: promotion.buySku,
    giftSku: promotion.giftSku,
    buyQuantity: promotion.buyQuantity,
    items: (promotion.items ?? []).map((item: any) => ({
      sku: item.product.sku,
      role: item.role,
      quantity: item.quantity,
    })),
    steps: (promotion.steps ?? []).map((step: any) => ({
      minOrderValue: step.minOrderValue.toNumber(),
      discountType: step.discountType,
      discountValue: step.discountValue.toNumber(),
      maxDiscountAmount: step.maxDiscountAmount ? step.maxDiscountAmount.toNumber() : null,
    })),
    createdAt: promotion.createdAt,
    updatedAt: promotion.updatedAt,
  };
}

export class PromotionService {
  async list(query: {
    keyword?: string;
    status?: string;
    promotionType?: string;
    minTierCode?: string;
    fromDate?: string;
    toDate?: string;
    page: number;
    pageSize: number;
  }) {
    const where: Prisma.PromotionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.promotionType ? { promotionType: query.promotionType } : {}),
      ...(query.minTierCode ? { minTier: { tierCode: query.minTierCode } } : {}),
      ...((query.fromDate || query.toDate)
        ? {
            startAt: {
              ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
            },
            endAt: {
              ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...(query.keyword
        ? {
            OR: [
              { promotionName: { contains: query.keyword, mode: "insensitive" } },
              { voucherCode: { contains: query.keyword, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [rows, totalItems] = await Promise.all([
      prisma.promotion.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          customer: { select: { customerCode: true } },
          minTier: { select: { tierCode: true } },
          steps: true,
          items: { include: { product: { select: { sku: true } } } },
          _count: { select: { ordersWon: true } },
        },
      }),
      prisma.promotion.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        ...toDto(row),
        usedCount: row._count.ordersWon,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async getDetail(voucherCode: string) {
    const promotion = await prisma.promotion.findUnique({
      where: { voucherCode },
      include: {
        customer: { select: { customerCode: true, fullName: true } },
        minTier: { select: { tierCode: true, tierName: true } },
        steps: true,
        ordersWon: {
          where: { status: "COMPLETED" },
          orderBy: { completedAt: "desc" },
          select: {
            orderCode: true,
            customerId: true,
            totalAmount: true,
            completedAt: true,
            customer: { select: { customerCode: true, fullName: true } },
          },
        },
      },
    });
    if (!promotion) throw error(404, "PROM_VOUCHER_NOT_FOUND", "Không tìm thấy voucher");
    const usedOrders = promotion.ordersWon;
    return {
      ...toDto(promotion),
      usedCount: usedOrders.length,
      usageHistory: usedOrders.map((order) => ({
        orderCode: order.orderCode,
        customerCode: order.customer?.customerCode ?? null,
        customerName: order.customer?.fullName ?? null,
        totalAmount: order.totalAmount.toNumber(),
        usedAt: order.completedAt,
      })),
    };
  }

  async create(input: PromotionInput, ctx: AuditContext) {
    const result = await this.resolveAndWrite(input, ctx, null);
    return toDto(result);
  }

  async update(voucherCode: string, input: PromotionInput, ctx: AuditContext) {
    const existing = await prisma.promotion.findUnique({
      where: { voucherCode },
      include: { _count: { select: { ordersWon: true } } },
    });
    if (!existing) throw error(404, "PROM_VOUCHER_NOT_FOUND", "Không tìm thấy voucher");
    if (existing._count.ordersWon > 0
      && (existing.discountType !== input.discountType
        || existing.discountValue?.toString() !== (input.discountValue == null ? null : new Prisma.Decimal(input.discountValue).toString()))) {
      throw error(409, "PROM_FIELD_LOCKED", "Voucher đã phát sinh giao dịch, không được sửa loại hoặc mức giảm");
    }
    const result = await this.resolveAndWrite(input, ctx, existing);
    return toDto(result);
  }

  private async resolveAndWrite(input: PromotionInput, ctx: AuditContext, existing: any) {
    const voucherCode = input.voucherCode?.trim().toUpperCase() ?? existing?.voucherCode ?? null;
    if (existing && voucherCode !== existing.voucherCode) {
      throw error(409, "PROM_VOUCHER_FIELD_LOCKED", "Không được đổi mã voucher sau khi tạo");
    }
    if (!voucherCode
      && ![
        "BUY_X_GET_Y",
        "COMBO",
        "TIER_1_ITEM_DISCOUNT",
        "TIER_2_BUY_X_GET_Y",
        "TIER_3_ORDER_TIER",
        "TIER_4_THRESHOLD_GIFT",
      ].includes(input.promotionType)) {
      throw error(422, "PROM_VOUCHER_CODE_REQUIRED", "Voucher bắt buộc có mã");
    }
    if (voucherCode) {
      const duplicated = await prisma.promotion.findFirst({
        where: { voucherCode, ...(existing ? { id: { not: existing.id } } : {}) },
      });
      if (duplicated) throw error(409, "PROM_VOUCHER_DUPLICATED", "Mã voucher đã tồn tại");
    }

    const customer = input.customerCode
      ? await prisma.customer.findUnique({ where: { customerCode: input.customerCode }, select: { id: true } })
      : null;
    if (input.customerCode && !customer) throw error(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng");
    const minTier = input.minTierCode
      ? await prisma.customerTier.findUnique({ where: { tierCode: input.minTierCode }, select: { id: true } })
      : null;
    if (input.minTierCode && !minTier) throw error(422, "CUS_TIER_INVALID", "Hạng thẻ tối thiểu không hợp lệ");

    const itemSkuList = [...new Set([
      ...input.items.map((item) => item.sku),
      ...(input.buySku ? [input.buySku] : []),
      ...(input.giftSku ? [input.giftSku] : []),
    ])];
    const itemProducts = itemSkuList.length
      ? await prisma.product.findMany({
          where: { sku: { in: itemSkuList } },
          select: { id: true, sku: true },
        })
      : [];
    const productBySku = new Map(itemProducts.map((product) => [product.sku, product]));
    for (const sku of itemSkuList) {
      if (!productBySku.has(sku)) {
        throw error(404, "PROD_NOT_FOUND", `Không tìm thấy sản phẩm ${sku}`);
      }
    }

    const data = {
      promotionName: input.promotionName,
      description: input.description ?? null,
      promotionType: input.promotionType,
      voucherCode,
      customerId: customer?.id ?? null,
      applyScope: input.applyScope ?? "ALL",
      discountType: input.discountType ?? null,
      discountValue: input.discountValue == null ? null : new Prisma.Decimal(input.discountValue),
      maxDiscountAmount: input.maxDiscountAmount == null ? null : new Prisma.Decimal(input.maxDiscountAmount),
      minOrderValue: new Prisma.Decimal(input.minOrderValue),
      minTierId: minTier?.id ?? null,
      startAt: new Date(input.startAt),
      endAt: new Date(input.endAt),
      usageLimit: input.usageLimit ?? null,
      limitPerCustomer: input.limitPerCustomer ?? null,
      maxQuantity: input.maxQuantity ?? null,
      promotionTier: input.promotionTier
        ?? (input.promotionType === "TIER_1_ITEM_DISCOUNT" ? 1
          : input.promotionType === "TIER_2_BUY_X_GET_Y" ? 2
          : input.promotionType === "TIER_3_ORDER_TIER" ? 3
          : input.promotionType === "TIER_4_THRESHOLD_GIFT" ? 4
          : null),
      thresholdAmount: input.thresholdAmount == null ? null : new Prisma.Decimal(input.thresholdAmount),
      buySku: input.buySku ?? null,
      giftSku: input.giftSku ?? null,
      buyQuantity: input.buyQuantity ?? null,
    };

    return prisma.$transaction(async (tx) => {
      const promotion = existing
        ? await tx.promotion.update({
            where: { id: existing.id },
            data: {
              ...data,
              steps: {
                deleteMany: {},
                create: input.steps.map((step) => ({
                  minOrderValue: new Prisma.Decimal(step.minOrderValue),
                  discountType: step.discountType,
                  discountValue: new Prisma.Decimal(step.discountValue),
                  maxDiscountAmount: step.maxDiscountAmount == null ? null : new Prisma.Decimal(step.maxDiscountAmount),
                })),
              },
              items: {
                deleteMany: {},
                create: [
                  ...input.items.map((item) => ({
                    productId: productBySku.get(item.sku)!.id,
                    role: item.role,
                    quantity: item.quantity,
                  })),
                  ...(input.buySku
                    ? [{ productId: productBySku.get(input.buySku)!.id, role: "BUY", quantity: input.buyQuantity ?? 1 }]
                    : []),
                  ...(input.giftSku
                    ? [{ productId: productBySku.get(input.giftSku)!.id, role: "GIFT", quantity: 1 }]
                    : []),
                ],
              },
            },
            include: { customer: true, minTier: true, steps: true },
          })
        : await tx.promotion.create({
            data: {
              ...data,
              status: "DRAFT",
              createdBy: ctx.userId,
              steps: {
                create: input.steps.map((step) => ({
                  minOrderValue: new Prisma.Decimal(step.minOrderValue),
                  discountType: step.discountType,
                  discountValue: new Prisma.Decimal(step.discountValue),
                  maxDiscountAmount: step.maxDiscountAmount == null ? null : new Prisma.Decimal(step.maxDiscountAmount),
                })),
              },
              items: {
                create: [
                  ...input.items.map((item) => ({
                    productId: productBySku.get(item.sku)!.id,
                    role: item.role,
                    quantity: item.quantity,
                  })),
                  ...(input.buySku
                    ? [{ productId: productBySku.get(input.buySku)!.id, role: "BUY", quantity: input.buyQuantity ?? 1 }]
                    : []),
                  ...(input.giftSku
                    ? [{ productId: productBySku.get(input.giftSku)!.id, role: "GIFT", quantity: 1 }]
                    : []),
                ],
              },
            },
            include: { customer: true, minTier: true, steps: true },
          });
      await writeAudit(tx, ctx, {
        action: existing ? "UPDATE_PROMOTION" : "CREATE_PROMOTION",
        module: "PROMOTION",
        entityType: "Promotion",
        entityId: promotion.id,
        details: { voucherCode, promotionName: input.promotionName },
      });
      return promotion;
    });
  }

  async setStatus(voucherCode: string, status: "ACTIVE" | "PAUSED" | "CANCELLED", ctx: AuditContext) {
    let promotion = await prisma.promotion.findUnique({ where: { voucherCode } });
    if (!promotion && /^PROMO_\d+$/.test(voucherCode)) {
      const id = Number(voucherCode.slice("PROMO_".length));
      promotion = await prisma.promotion.findUnique({ where: { id } });
    }
    if (!promotion) throw error(404, "PROM_VOUCHER_NOT_FOUND", "Không tìm thấy voucher");
    const now = new Date();
    if (status === "ACTIVE" && now > promotion.endAt) {
      throw error(422, "PROM_VOUCHER_EXPIRED", "Voucher đã hết hạn");
    }
    return prisma.$transaction(async (tx) => {
      const updated = await tx.promotion.update({
        where: { id: promotion.id },
        data: { status },
        include: { customer: true, minTier: true, steps: true },
      });
      await writeAudit(tx, ctx, {
        action: status === "ACTIVE" ? "RESUME_PROMOTION" : status === "PAUSED" ? "PAUSE_PROMOTION" : "CANCEL_PROMOTION",
        module: "PROMOTION",
        entityType: "Promotion",
        entityId: promotion.id,
        details: { voucherCode, status },
      });
      return toDto(updated);
    });
  }

  async report(voucherCode: string) {
    const promotion = await prisma.promotion.findUnique({
      where: { voucherCode },
      include: {
        ordersWon: {
          where: { status: "COMPLETED" },
          select: { id: true, orderCode: true, totalAmount: true, orderDiscountAmount: true, completedAt: true, customer: { select: { customerCode: true, fullName: true } } },
        },
      },
    });
    if (!promotion) throw error(404, "PROM_VOUCHER_NOT_FOUND", "Không tìm thấy voucher");
    const orders = promotion.ordersWon;
    const totalDiscount = orders.reduce((sum, order) => sum.add(order.orderDiscountAmount), new Prisma.Decimal(0));
    const totalRevenue = orders.reduce((sum, order) => sum.add(order.totalAmount), new Prisma.Decimal(0));
    const uniqueCustomers = new Set(orders.map((order) => order.customer?.customerCode).filter(Boolean)).size;
    return {
      voucherCode: promotion.voucherCode,
      totalUsage: orders.length,
      totalDiscountAmount: totalDiscount.toNumber(),
      totalRevenueGenerated: totalRevenue.toNumber(),
      uniqueCustomers,
      averageOrderValue: orders.length ? totalRevenue.div(orders.length).toDecimalPlaces(2).toNumber() : 0,
      averageDiscountPerOrder: orders.length ? totalDiscount.div(orders.length).toDecimalPlaces(2).toNumber() : 0,
      orders: orders.map((order) => ({
        orderCode: order.orderCode,
        customerCode: order.customer?.customerCode ?? null,
        customerName: order.customer?.fullName ?? null,
        orderValue: order.totalAmount.toNumber(),
        discountAmount: order.orderDiscountAmount.toNumber(),
        usedAt: order.completedAt,
      })),
    };
  }
}
