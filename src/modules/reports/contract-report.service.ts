import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import {
  addDays,
  endOfDayVN,
  startOfDayVN,
  todayVN,
} from "../../utils/date";
import type {
  ComparisonQuery,
  ProductReportQuery,
  PurchasesReportQuery,
  ReportDateQuery,
  SalesReportQuery,
} from "./revenue-report.schema";

function decimal(value: Prisma.Decimal.Value = 0) {
  return new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function reportError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function getPeriodRange(query: ReportDateQuery) {
  const today = todayVN();
  const fromDate = query.fromDate ?? query.from_date;
  const toDate = query.toDate ?? query.to_date;
  if (query.period) {
    if (query.period === "TODAY") return { from: today, to: today };
    if (query.period === "THIS_WEEK") {
      const date = new Date(`${today}T12:00:00+07:00`);
      const day = date.getDay();
      const diff = day === 0 ? 6 : day - 1;
      date.setDate(date.getDate() - diff);
      return { from: date.toISOString().slice(0, 10), to: today };
    }
    if (query.period === "THIS_MONTH") return { from: `${today.slice(0, 7)}-01`, to: today };
    const quarter = Math.floor((Number(today.slice(5, 7)) - 1) / 3);
    return { from: `${today.slice(0, 4)}-${String(quarter * 3 + 1).padStart(2, "0")}-01`, to: today };
  }
  return { from: fromDate ?? today, to: toDate ?? today };
}

export class ContractReportService {
  private async getNetRevenue(from: string, to: string) {
    const orders = await prisma.order.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: startOfDayVN(from), lte: endOfDayVN(to) },
      },
      select: {
        id: true,
        totalAmount: true,
        exchangeCreditAmount: true,
        returnOrders: { select: { status: true, totalRefundAmount: true } },
      },
    });

    let net = decimal(0);
    for (const order of orders) {
      const refunded = order.returnOrders
        .filter((item) => item.status === "COMPLETED")
        .reduce((sum, item) => sum.plus(item.totalRefundAmount), decimal(0));
      const payable = decimal(order.totalAmount).minus(order.exchangeCreditAmount);
      if (!refunded.greaterThanOrEqualTo(payable) && payable.minus(refunded).greaterThan(0)) {
        net = net.plus(payable.minus(refunded));
      }
    }
    return net;
  }

  async getRevenue(query: ReportDateQuery) {
    const range = getPeriodRange(query);
    const gte = startOfDayVN(range.from);
    const lte = endOfDayVN(range.to);
    const netRevenue = await this.getNetRevenue(range.from, range.to);

    const orders = await prisma.order.findMany({
      where: { status: "COMPLETED", completedAt: { gte, lte } },
      select: {
        id: true,
        completedAt: true,
        totalAmount: true,
        exchangeCreditAmount: true,
        paymentMethod: true,
        returnOrders: { select: { status: true, totalRefundAmount: true } },
      },
    });

    const trendMap = new Map<string, typeof netRevenue>();
    const paymentMap = new Map<string, typeof netRevenue>();
    for (const order of orders) {
      const refunded = order.returnOrders
        .filter((item) => item.status === "COMPLETED")
        .reduce((sum, item) => sum.plus(item.totalRefundAmount), decimal(0));
      const payable = decimal(order.totalAmount).minus(order.exchangeCreditAmount);
      if (refunded.greaterThanOrEqualTo(payable)) continue;
      const net = payable.minus(refunded);
      if (!order.completedAt) continue;
      const date = order.completedAt.toISOString().slice(0, 10);
      trendMap.set(date, (trendMap.get(date) ?? decimal(0)).plus(net));
      const method = order.paymentMethod ?? "UNSPECIFIED";
      paymentMap.set(method, (paymentMap.get(method) ?? decimal(0)).plus(net));
    }

    return {
      period: query.period ?? null,
      fromDate: range.from,
      toDate: range.to,
      netRevenue: netRevenue.toNumber(),
      trend: Array.from(trendMap.entries()).sort(([a], [b]) => a.localeCompare(b))
        .map(([date, amount]) => ({ date, netRevenue: amount.toNumber() })),
      paymentMethods: Array.from(paymentMap.entries())
        .sort((a, b) => b[1].greaterThan(a[1]) ? 1 : -1)
        .map(([method, amount]) => ({ method, amount: amount.toNumber() })),
    };
  }

  async getSales(query: SalesReportQuery) {
    const range = getPeriodRange(query);
    const shiftId = query.shiftId ?? query.shift_id;
    const cashierId = query.cashierId ?? query.cashier_id;
    const where: Prisma.OrderWhereInput = {
      status: "COMPLETED",
      completedAt: { gte: startOfDayVN(range.from), lte: endOfDayVN(range.to) },
      ...(shiftId ? { shiftId } : {}),
      ...(cashierId ? { cashierId } : {}),
    };
    const orders = await prisma.order.findMany({
      where,
      select: {
        totalAmount: true,
        exchangeCreditAmount: true,
        cashierId: true,
        shiftId: true,
        cashier: { select: { fullName: true } },
        returnOrders: { select: { status: true, totalRefundAmount: true } },
      },
    });

    const cashierMap = new Map<number, { fullName: string; amount: Prisma.Decimal }>();
    const shiftMap = new Map<number, { totalOrders: number; amount: Prisma.Decimal }>();
    let net = decimal(0);
    for (const order of orders) {
      const refunded = order.returnOrders
        .filter((item) => item.status === "COMPLETED")
        .reduce((sum, item) => sum.plus(item.totalRefundAmount), decimal(0));
      const payable = decimal(order.totalAmount).minus(order.exchangeCreditAmount);
      if (refunded.greaterThanOrEqualTo(payable)) continue;
      const amount = payable.minus(refunded);
      net = net.plus(amount);

      const cashier = cashierMap.get(order.cashierId);
      cashierMap.set(order.cashierId, {
        fullName: order.cashier.fullName,
        amount: (cashier?.amount ?? decimal(0)).plus(amount),
      });
      const shift = shiftMap.get(order.shiftId);
      shiftMap.set(order.shiftId, {
        totalOrders: (shift?.totalOrders ?? 0) + 1,
        amount: (shift?.amount ?? decimal(0)).plus(amount),
      });
    }

    return {
      period: query.period ?? null,
      fromDate: range.from,
      toDate: range.to,
      totalOrders: orders.filter((order) => {
        const refunded = order.returnOrders.filter((item) => item.status === "COMPLETED")
          .reduce((sum, item) => sum.plus(item.totalRefundAmount), decimal(0));
        const payable = decimal(order.totalAmount).minus(order.exchangeCreditAmount);
        return !refunded.greaterThanOrEqualTo(payable);
      }).length,
      averageOrderValue: (() => {
        const count = Array.from(shiftMap.values()).reduce((sum, item) => sum + item.totalOrders, 0);
        return count === 0 ? 0 : net.div(count).toDecimalPlaces(2).toNumber();
      })(),
      cashiers: Array.from(cashierMap.entries()).map(([cashierId, value]) => ({
        cashierId,
        fullName: value.fullName,
        totalSales: value.amount.toNumber(),
      })),
      shifts: Array.from(shiftMap.entries()).map(([shiftId, value]) => ({
        shiftId,
        totalOrders: value.totalOrders,
        totalSales: value.amount.toNumber(),
      })),
    };
  }

  async getPurchases(query: PurchasesReportQuery) {
    const range = getPeriodRange(query);
    const supplierCode = query.supplierCode ?? query.supplier_code;
    const where: Prisma.PurchaseOrderWhereInput = {
      status: "COMPLETED",
      createdAt: { gte: startOfDayVN(range.from), lte: endOfDayVN(range.to) },
      ...(supplierCode ? { supplier: { supplierCode } } : {}),
    };
    const orders = await prisma.purchaseOrder.findMany({
      where,
      select: {
        totalAmount: true,
        supplier: { select: { purchaseOrders: { select: { totalAmount: true } } } },
        details: { select: { product: { select: { brand: { select: { brandCode: true } } } }, lineTotal: true } },
      },
    });
    const brandMap = new Map<string, Prisma.Decimal>();
    let totalAmount = decimal(0);
    for (const order of orders) {
      totalAmount = totalAmount.plus(order.totalAmount);
      for (const detail of order.details) {
        const code = detail.product.brand.brandCode;
        brandMap.set(code, (brandMap.get(code) ?? decimal(0)).plus(detail.lineTotal));
      }
    }
    const brandShare = Array.from(brandMap.entries()).map(([brandCode, amount]) => ({
      brandCode,
      amount: amount.toNumber(),
      percent: totalAmount.isZero() ? 0 : amount.div(totalAmount).times(100).toDecimalPlaces(2).toNumber(),
    })).sort((a, b) => b.amount - a.amount);
    return {
      period: query.period ?? null,
      fromDate: range.from,
      toDate: range.to,
      totalPurchaseOrders: orders.length,
      totalAmount: totalAmount.toNumber(),
      brandShare,
    };
  }

  async getProducts(query: ProductReportQuery) {
    const range = getPeriodRange(query);
    const details = await prisma.orderDetail.findMany({
      where: {
        order: {
          status: "COMPLETED",
          completedAt: { gte: startOfDayVN(range.from), lte: endOfDayVN(range.to) },
        },
      },
      select: {
        quantity: true,
        lineTotal: true,
        product: { select: { sku: true, productName: true } },
      },
    });
    const map = new Map<string, { productName: string; quantitySold: number; revenue: Prisma.Decimal }>();
    for (const detail of details) {
      const current = map.get(detail.product.sku);
      map.set(detail.product.sku, {
        productName: detail.product.productName,
        quantitySold: (current?.quantitySold ?? 0) + detail.quantity,
        revenue: (current?.revenue ?? decimal(0)).plus(detail.lineTotal),
      });
    }
    const sorted = Array.from(map.entries()).sort((a, b) =>
      query.type === "SLOW_MOVING"
        ? a[1].quantitySold - b[1].quantitySold || b[1].revenue.minus(a[1].revenue).toNumber()
        : b[1].quantitySold - a[1].quantitySold || b[1].revenue.minus(a[1].revenue).toNumber());
    return {
      period: query.period ?? null,
      fromDate: range.from,
      toDate: range.to,
      type: query.type,
      items: sorted.map(([sku, value], index) => ({
        rank: index + 1,
        sku,
        productName: value.productName,
        quantitySold: value.quantitySold,
        revenue: value.revenue.toNumber(),
      })),
    };
  }

  async getCustomers(query: ReportDateQuery) {
    const range = getPeriodRange(query);
    const gte = startOfDayVN(range.from);
    const lte = endOfDayVN(range.to);
    const [newCustomers, tierDistributionData, completedOrders, topRows] = await Promise.all([
      prisma.customer.count({ where: { createdAt: { gte, lte } } }),
      prisma.customer.groupBy({ by: ["tierId"], _count: { _all: true } }),
      prisma.order.findMany({
        where: { status: "COMPLETED", completedAt: { gte, lte }, customerId: { not: null } },
        select: { customerId: true, totalAmount: true, exchangeCreditAmount: true },
      }),
      prisma.customer.findMany({
        where: { orders: { some: { status: "COMPLETED", completedAt: { gte, lte } } } },
        select: { customerCode: true, fullName: true, totalSpent: true },
        take: 10,
        orderBy: { totalSpent: "desc" },
      }),
    ]);
    const tiers = await prisma.customerTier.findMany({ select: { id: true, tierCode: true } });
    const tierMap = new Map(tiers.map((tier) => [tier.id, tier.tierCode]));
    const tierDistribution = tierDistributionData.map((row) => ({
      tier: tierMap.get(row.tierId) ?? "UNKNOWN",
      count: row._count._all,
    }));

    const customerOrderCounts = new Map<number, number>();
    let customerSpent = decimal(0);
    for (const order of completedOrders) {
      if (order.customerId === null) continue;
      customerOrderCounts.set(order.customerId, (customerOrderCounts.get(order.customerId) ?? 0) + 1);
      customerSpent = customerSpent.plus(decimal(order.totalAmount).minus(order.exchangeCreditAmount));
    }
    const activeCustomerCount = customerOrderCounts.size;
    const returningCustomerCount = Array.from(customerOrderCounts.values()).filter((count) => count >= 2).length;
    void customerSpent;

    return {
      period: query.period ?? null,
      fromDate: range.from,
      toDate: range.to,
      newCustomers,
      tierDistribution,
      retentionRate: activeCustomerCount === 0 ? 0 : Number((returningCustomerCount / activeCustomerCount).toFixed(4)),
      topCustomers: topRows.map((customer) => ({
        customerCode: customer.customerCode,
        fullName: customer.fullName,
        totalSpent: decimal(customer.totalSpent).toNumber(),
      })),
    };
  }

  async getDashboard() {
    const today = todayVN();
    const gte = startOfDayVN(today);
    const lte = endOfDayVN(today);
    const [orders, nearExpiry, newCustomerCount] = await Promise.all([
      prisma.order.findMany({
        where: { status: "COMPLETED", completedAt: { gte, lte } },
        select: { totalAmount: true, exchangeCreditAmount: true, customerId: true, returnOrders: { select: { status: true, totalRefundAmount: true } } },
      }),
      prisma.batch.count({
        where: {
          onHandQty: { gt: 0 },
          expDate: {
            gte: new Date(`${today}T00:00:00.000Z`),
            lte: new Date(`${addDays(today, 30)}T23:59:59.999Z`),
          },
        },
      }),
      prisma.customer.count({ where: { createdAt: { gte, lte } } }),
    ]);
    let todayRevenue = decimal(0);
    const served = new Set<number>();
    for (const order of orders) {
      const refunded = order.returnOrders
        .filter((item) => item.status === "COMPLETED")
        .reduce((sum, item) => sum.plus(item.totalRefundAmount), decimal(0));
      const payable = decimal(order.totalAmount).minus(order.exchangeCreditAmount);
      if (refunded.greaterThanOrEqualTo(payable)) continue;
      todayRevenue = todayRevenue.plus(payable.minus(refunded));
      if (order.customerId !== null) served.add(order.customerId);
    }

    const last7 = await this.getRevenueTrend(addDays(today, -6), today);
    const categoryRows = await prisma.orderDetail.findMany({
      where: { order: { status: "COMPLETED", completedAt: { gte: startOfDayVN(addDays(today, -6)), lte } } },
      select: { lineTotal: true, product: { select: { category: { select: { categoryName: true } } } } },
    });
    const categoryMap = new Map<string, Prisma.Decimal>();
    for (const row of categoryRows) {
      const name = row.product.category.categoryName;
      categoryMap.set(name, (categoryMap.get(name) ?? decimal(0)).plus(row.lineTotal));
    }
    const categoryTotal = Array.from(categoryMap.values()).reduce((sum, value) => sum.plus(value), decimal(0));
    const stockAlerts = await prisma.product.findMany({
      where: { status: "ACTIVE", isSellable: true },
      select: { sku: true, batches: { select: { onHandQty: true, blockedQty: true } } },
    });
    return {
      kpi: {
        todayRevenue: todayRevenue.toNumber(),
        completedOrders: orders.length,
        servedCustomers: served.size || newCustomerCount,
        nearExpiryBatches: nearExpiry,
      },
      revenueLast7Days: last7,
      salesByCategory: Array.from(categoryMap.entries()).map(([categoryName, amount]) => ({
        categoryName,
        percent: categoryTotal.isZero() ? 0 : amount.div(categoryTotal).times(100).toDecimalPlaces(2).toNumber(),
      })),
      stockAlerts: stockAlerts
        .map((product) => ({
          sku: product.sku,
          availableQty: product.batches.reduce((sum, batch) => sum + batch.onHandQty - batch.blockedQty, 0),
        }))
        .filter((item) => item.availableQty <= 0)
        .map((item) => ({ sku: item.sku, alertType: "OUT_OF_STOCK" })),
    };
  }

  private async getRevenueTrend(from: string, to: string) {
    const orders = await prisma.order.findMany({
      where: { status: "COMPLETED", completedAt: { gte: startOfDayVN(from), lte: endOfDayVN(to) } },
      select: { completedAt: true, totalAmount: true, exchangeCreditAmount: true, returnOrders: { select: { status: true, totalRefundAmount: true } } },
    });
    const map = new Map<string, Prisma.Decimal>();
    for (const order of orders) {
      if (!order.completedAt) continue;
      const refunded = order.returnOrders.filter((item) => item.status === "COMPLETED")
        .reduce((sum, item) => sum.plus(item.totalRefundAmount), decimal(0));
      const payable = decimal(order.totalAmount).minus(order.exchangeCreditAmount);
      if (refunded.greaterThanOrEqualTo(payable)) continue;
      const date = order.completedAt.toISOString().slice(0, 10);
      map.set(date, (map.get(date) ?? decimal(0)).plus(payable.minus(refunded)));
    }
    const result = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      result.push({ date, netRevenue: (map.get(date) ?? decimal(0)).toNumber() });
    }
    return result;
  }

  async getComparison(reportType: string, query: ComparisonQuery) {
    void reportType;
    if (!["revenue", "sales", "purchases", "products", "customers", "dashboard"].includes(reportType)) {
      throw reportError(422, "REP_REPORT_TYPE_INVALID", "Loại báo cáo không hợp lệ");
    }
    const current = await this.getNetRevenue(query.fromDate, query.toDate);
    let compareFrom: string;
    let compareTo: string;
    if (query.compareType === "SAME_PERIOD_LAST_YEAR") {
      compareFrom = `${Number(query.fromDate.slice(0, 4)) - 1}${query.fromDate.slice(4)}`;
      compareTo = `${Number(query.toDate.slice(0, 4)) - 1}${query.toDate.slice(4)}`;
    } else {
      const from = new Date(`${query.fromDate}T12:00:00+07:00`);
      const to = new Date(`${query.toDate}T12:00:00+07:00`);
      const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
      compareTo = addDays(query.fromDate, -1);
      compareFrom = addDays(compareTo, -(days - 1));
    }
    const compare = await this.getNetRevenue(compareFrom, compareTo);
    const growthRate = compare.isZero() ? null : current.minus(compare).div(compare).toDecimalPlaces(4).toNumber();
    return {
      reportType,
      compareType: query.compareType,
      current: { netRevenue: current.toNumber(), fromDate: query.fromDate, toDate: query.toDate },
      compare: { netRevenue: compare.toNumber(), fromDate: compareFrom, toDate: compareTo },
      growthRate,
    };
  }
}
