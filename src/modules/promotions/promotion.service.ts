import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import type {
  CreatePromotionInput,
  ListPromotionsQuery,
  UpdatePromotionInput,
} from "./promotion.schema";

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

function createPromotionError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function toVietnamDateStart(date: string) {
  return new Date(`${date}T00:00:00+07:00`);
}

function toVietnamDateEnd(date: string) {
  return new Date(toVietnamDateStart(date).getTime() + 24 * 60 * 60 * 1000 - 1);
}

function toDateStringInVietnam(date: Date) {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

function effectiveStatus(promotion: { status: string; startAt: Date; endAt: Date }, now = new Date()) {
  if (promotion.status === "PAUSED") return "PAUSED";
  if (promotion.status === "EXPIRED" || promotion.endAt < now) return "EXPIRED";
  if (promotion.startAt > now) return "PENDING";
  return "ACTIVE";
}

function promotionWhereForStatus(status: string, now: Date): Prisma.PromotionWhereInput {
  if (status === "PAUSED") return { status: "PAUSED" };
  if (status === "PENDING") {
    return { status: { not: "PAUSED" }, startAt: { gt: now }, endAt: { gte: now } };
  }
  if (status === "ACTIVE") {
    return { status: { notIn: ["PAUSED", "EXPIRED"] }, startAt: { lte: now }, endAt: { gte: now } };
  }
  return {
    OR: [
      { status: "EXPIRED" },
      { status: { not: "PAUSED" }, endAt: { lt: now } },
    ],
  };
}

function numberValue(value: Prisma.Decimal | null) {
  return value?.toNumber() ?? null;
}

export class PromotionService {
  private async getUsageCount(promotionId: number) {
    return prisma.order.count({
      where: {
        status: "COMPLETED",
        OR: [
          { orderPromotionId: promotionId },
          { orderDetails: { some: { linePromotionId: promotionId } } },
        ],
      },
    });
  }

  async list(query: ListPromotionsQuery) {
    const now = new Date();
    const where: Prisma.PromotionWhereInput = {};
    const filters: Prisma.PromotionWhereInput[] = [];

    if (query.keyword?.trim()) {
      filters.push({
        OR: [
          { voucherCode: { contains: query.keyword.trim(), mode: "insensitive" } },
          { promotionName: { contains: query.keyword.trim(), mode: "insensitive" } },
        ],
      });
    }
    if (query.status) filters.push(promotionWhereForStatus(query.status, now));
    if (filters.length) where.AND = filters;

    const skip = (query.page - 1) * query.pageSize;
    const [promotions, totalItems] = await Promise.all([
      prisma.promotion.findMany({
        where,
        skip,
        take: query.pageSize,
        orderBy: { id: "desc" },
        select: {
          id: true,
          voucherCode: true,
          promotionName: true,
          discountType: true,
          discountValue: true,
          startAt: true,
          endAt: true,
          status: true,
          usageLimit: true,
        },
      }),
      prisma.promotion.count({ where }),
    ]);

    const items = await Promise.all(promotions.map(async (promotion) => ({
      voucherCode: promotion.voucherCode,
      promotionName: promotion.promotionName,
      discountType: promotion.discountType,
      discountValue: numberValue(promotion.discountValue),
      startDate: toDateStringInVietnam(promotion.startAt),
      endDate: toDateStringInVietnam(promotion.endAt),
      status: effectiveStatus(promotion, now),
      usedCount: await this.getUsageCount(promotion.id),
      usageLimit: promotion.usageLimit,
    })));

    return { items, page: query.page, pageSize: query.pageSize, totalItems };
  }

  async create(input: CreatePromotionInput, createdBy: number) {
    if (input.applyScope !== "ALL") {
      throw createPromotionError(
        422,
        "PROM_SCOPE_NOT_SUPPORTED",
        "Hiện contract chỉ hỗ trợ applyScope ALL",
      );
    }
    if (input.promotionType === "BUY_X_GET_Y" || input.promotionType === "COMBO") {
      throw createPromotionError(
        422,
        "PROM_TYPE_NOT_SUPPORTED",
        "BUY_X_GET_Y và COMBO cần contract danh sách sản phẩm trước khi hỗ trợ",
      );
    }

    try {
      const promotion = await prisma.promotion.create({
        data: {
          promotionName: input.promotionName,
          promotionType: input.promotionType,
          voucherCode: input.voucherCode,
          applyScope: input.applyScope,
          discountType: input.discountType,
          discountValue: new Prisma.Decimal(input.discountValue),
          maxDiscountAmount: input.maxDiscountAmount === undefined
            ? null
            : new Prisma.Decimal(input.maxDiscountAmount),
          minOrderValue: new Prisma.Decimal(input.minOrderValue),
          startAt: toVietnamDateStart(input.startDate),
          endAt: toVietnamDateEnd(input.endDate),
          usageLimit: input.usageLimit,
          limitPerCustomer: input.limitPerCustomer,
          status: "PENDING",
          createdBy,
          steps: input.steps.length
            ? {
                create: input.steps.map((step) => ({
                  minOrderValue: new Prisma.Decimal(step.minOrderValue),
                  discountType: step.discountType,
                  discountValue: new Prisma.Decimal(step.discountValue),
                  maxDiscountAmount: step.maxDiscountAmount === undefined
                    ? null
                    : new Prisma.Decimal(step.maxDiscountAmount),
                })),
              }
            : undefined,
        },
        select: { voucherCode: true, promotionName: true, status: true },
      });
      return promotion;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw createPromotionError(
          409,
          "PROM_VOUCHER_DUPLICATED",
          "Mã Voucher này đã tồn tại, vui lòng chọn mã khác",
        );
      }
      throw error;
    }
  }

  async update(voucherCode: string, input: UpdatePromotionInput) {
    const promotion = await prisma.promotion.findUnique({ where: { voucherCode } });
    if (!promotion) {
      throw createPromotionError(404, "PROM_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
    }

    const usedCount = await this.getUsageCount(promotion.id);
    if (usedCount > 0) {
      const allowed = new Set(["endDate", "usageLimit"]);
      if (Object.keys(input).some((key) => !allowed.has(key))) {
        throw createPromotionError(
          409,
          "PROM_FIELD_LOCKED",
          "Chương trình đã phát sinh giao dịch, chỉ được kéo dài ngày kết thúc hoặc tăng usageLimit",
        );
      }
      if (input.endDate && toVietnamDateEnd(input.endDate) < promotion.endAt) {
        throw createPromotionError(422, "PROM_DATE_RANGE_INVALID", "Ngày kết thúc chỉ được kéo dài");
      }
      if (input.usageLimit !== undefined
        && (
          promotion.usageLimit === null
          || input.usageLimit <= promotion.usageLimit
          || input.usageLimit < usedCount
        )) {
        throw createPromotionError(
          422,
          "PROM_LIMIT_INVALID",
          "usageLimit chỉ được tăng và không được thấp hơn số lượt đã dùng",
        );
      }
    }

    const startDate = input.startDate ?? toDateStringInVietnam(promotion.startAt);
    const endDate = input.endDate ?? toDateStringInVietnam(promotion.endAt);
    if (startDate > endDate) {
      throw createPromotionError(
        422,
        "PROM_DATE_RANGE_INVALID",
        "Ngày bắt đầu không được lớn hơn ngày kết thúc",
      );
    }
    const nextDiscountType = input.discountType ?? promotion.discountType;
    const nextDiscountValue = input.discountValue ?? promotion.discountValue?.toNumber() ?? 0;
    if (nextDiscountType === "PERCENT" && nextDiscountValue > 100) {
      throw createPromotionError(422, "PROM_DISCOUNT_VALUE_INVALID", "Mức giảm không hợp lệ");
    }
    if (
      (promotion.promotionType === "PERCENT_ORDER" && nextDiscountType !== "PERCENT")
      || (promotion.promotionType === "FIXED_ORDER" && nextDiscountType !== "FIXED_AMOUNT")
    ) {
      throw createPromotionError(422, "PROM_DISCOUNT_VALUE_INVALID", "Mức giảm không hợp lệ");
    }

    const updated = await prisma.promotion.update({
      where: { id: promotion.id },
      data: {
        promotionName: input.promotionName,
        discountType: input.discountType,
        discountValue: input.discountValue === undefined ? undefined : new Prisma.Decimal(input.discountValue),
        minOrderValue: input.minOrderValue === undefined ? undefined : new Prisma.Decimal(input.minOrderValue),
        startAt: input.startDate === undefined ? undefined : toVietnamDateStart(input.startDate),
        endAt: input.endDate === undefined ? undefined : toVietnamDateEnd(input.endDate),
        usageLimit: input.usageLimit,
        limitPerCustomer: input.limitPerCustomer,
      },
      select: {
        voucherCode: true,
        promotionName: true,
        discountType: true,
        discountValue: true,
        startAt: true,
        endAt: true,
        status: true,
        usageLimit: true,
      },
    });

    return {
      voucherCode: updated.voucherCode,
      promotionName: updated.promotionName,
      discountType: updated.discountType,
      discountValue: numberValue(updated.discountValue),
      startDate: toDateStringInVietnam(updated.startAt),
      endDate: toDateStringInVietnam(updated.endAt),
      status: effectiveStatus(updated),
      usageLimit: updated.usageLimit,
    };
  }

  async toggle(voucherCode: string) {
    const promotion = await prisma.promotion.findUnique({ where: { voucherCode } });
    if (!promotion) {
      throw createPromotionError(404, "PROM_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
    }

    const status = effectiveStatus(promotion);
    if (status !== "ACTIVE" && status !== "PAUSED") {
      throw createPromotionError(409, "PROM_STATUS_INVALID", "Chỉ có thể tạm dừng hoặc kích hoạt chương trình đang hiệu lực");
    }
    if (status === "PAUSED" && promotion.endAt < new Date()) {
      throw createPromotionError(409, "PROM_STATUS_INVALID", "Chương trình đã hết hạn, không thể kích hoạt lại");
    }
    const nextStatus = status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    const updated = await prisma.promotion.update({
      where: { id: promotion.id },
      data: { status: nextStatus },
      select: { voucherCode: true, status: true },
    });

    return { ...updated, status: nextStatus };
  }

  async report(voucherCode: string) {
    const promotion = await prisma.promotion.findUnique({
      where: { voucherCode },
      select: { id: true, usageLimit: true },
    });
    if (!promotion) {
      throw createPromotionError(404, "PROM_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
    }

    const orders = await prisma.order.findMany({
      where: {
        status: "COMPLETED",
        OR: [
          { orderPromotionId: promotion.id },
          { orderDetails: { some: { linePromotionId: promotion.id } } },
        ],
      },
      orderBy: { completedAt: "asc" },
      select: {
        orderCode: true,
        subtotalAmount: true,
        orderPromotionId: true,
        orderDiscountAmount: true,
        totalAmount: true,
        completedAt: true,
        customer: { select: { id: true, customerCode: true, fullName: true } },
        orderDetails: {
          where: { linePromotionId: promotion.id },
          select: { lineDiscount: true },
        },
      },
    });

    const usageByDate = new Map<string, { date: string; usageCount: number; revenue: number }>();
    const customerUsage = new Map<number, { customerCode: string; fullName: string; usageCount: number }>();
    const reportOrders = orders.map((order) => {
      const orderValue = order.subtotalAmount.toNumber();
      const lineDiscount = order.orderDetails.reduce(
        (total, detail) => total + detail.lineDiscount.toNumber(),
        0,
      );
      const discountAmount = order.orderPromotionId === promotion.id
        ? order.orderDiscountAmount.toNumber()
        : lineDiscount;
      const paidAmount = order.totalAmount.toNumber();
      const date = order.completedAt ? toDateStringInVietnam(order.completedAt) : "";
      const daily = usageByDate.get(date) ?? { date, usageCount: 0, revenue: 0 };
      daily.usageCount += 1;
      daily.revenue += orderValue;
      usageByDate.set(date, daily);
      if (order.customer) {
        const customer = customerUsage.get(order.customer.id) ?? {
          customerCode: order.customer.customerCode,
          fullName: order.customer.fullName,
          usageCount: 0,
        };
        customer.usageCount += 1;
        customerUsage.set(order.customer.id, customer);
      }
      return {
        orderCode: order.orderCode,
        customerName: order.customer?.fullName ?? null,
        orderValue,
        discountAmount,
        paidAmount,
        usedAt: order.completedAt,
      };
    });

    const totalUsage = reportOrders.length;
    const totalDiscountAmount = reportOrders.reduce((total, order) => total + order.discountAmount, 0);
    const totalRevenueGenerated = reportOrders.reduce((total, order) => total + order.orderValue, 0);
    const customers = Array.from(customerUsage.values()).sort((a, b) => b.usageCount - a.usageCount);

    return {
      totalUsage,
      totalDiscountAmount,
      totalRevenueGenerated,
      uniqueCustomers: customers.length,
      averageOrderValue: totalUsage ? totalRevenueGenerated / totalUsage : 0,
      averageDiscountPerOrder: totalUsage ? totalDiscountAmount / totalUsage : 0,
      usageRate: promotion.usageLimit ? totalUsage / promotion.usageLimit : 0,
      usageByDate: Array.from(usageByDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
      orders: reportOrders,
      topCustomers: customers.slice(0, 10),
    };
  }
}
