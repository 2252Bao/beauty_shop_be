import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { addDays, endOfDayVN, startOfDayVN, todayVN } from "../../utils/date";
import type {
  EmployeePerformanceQuery,
  ExecutiveDashboardQuery,
  OrderHistoryQuery,
} from "./revenue-report.schema";

function error(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

function decimal(value: Prisma.Decimal.Value = 0) {
  return new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export class RevenueReportService {
  private getRange(query: {
    preset: "TODAY" | "LAST_7_DAYS" | "THIS_MONTH" | "CUSTOM";
    from_date?: string;
    to_date?: string;
  }) {
    const today = todayVN();
    let from = today;
    let to = today;
    if (query.preset === "LAST_7_DAYS") {
      from = addDays(today, -6);
    } else if (query.preset === "THIS_MONTH") {
      from = `${today.slice(0, 7)}-01`;
    } else if (query.preset === "CUSTOM") {
      from = query.from_date!;
      to = query.to_date!;
    }
    if (query.preset !== "CUSTOM") to = today;
    return { from, to };
  }

  async getExecutiveDashboard(query: ExecutiveDashboardQuery) {
    const range = this.getRange(query);
    const gte = startOfDayVN(range.from);
    const lt = endOfDayVN(range.to);
    const completedWhere: Prisma.OrderWhereInput = {
      status: "COMPLETED",
      completedAt: { gte, lte: lt },
      ...(query.brand_id && query.brand_id !== "ALL"
        ? { orderDetails: { some: { product: { brandId: { equals: Number(query.brand_id) } } } } }
        : {}),
    };

    const [orders, returned, previousOrders, previousReturned, categoryRows] = await Promise.all([
      prisma.order.findMany({
        where: completedWhere,
        select: { totalAmount: true, exchangeCreditAmount: true, orderDetails: { select: { costPrice: true, quantity: true, lineTotal: true, product: { select: { category: { select: { categoryName: true } } } } } } },
      }),
      prisma.returnOrder.aggregate({
        where: {
          status: "COMPLETED",
          createdAt: { gte, lte: lt },
          originalOrder: completedWhere,
        },
        _sum: { totalRefundAmount: true },
      }),
      this.getPreviousPeriodOrders(range),
      this.getPreviousPeriodReturns(range),
      prisma.orderDetail.findMany({
        where: {
          order: completedWhere,
        },
        select: {
          lineTotal: true,
          product: { select: { category: { select: { categoryName: true } } } },
        },
      }),
    ]);

    const grossSales = orders.reduce((sum, order) =>
      sum.plus(order.totalAmount.minus(order.exchangeCreditAmount)), decimal(0));
    const refunds = decimal(returned._sum.totalRefundAmount ?? 0);
    const revenue = decimal(grossSales.minus(refunds));
    const cost = orders.reduce((sum, order) =>
      sum.plus(order.orderDetails.reduce((lineSum, line) =>
        lineSum.plus(decimal(line.costPrice).times(line.quantity)), decimal(0))), decimal(0));
    const grossProfit = decimal(revenue.minus(cost));
    const margin = revenue.isZero() ? new Prisma.Decimal(0) : grossProfit.div(revenue).times(100).toDecimalPlaces(2);

    const previousRevenue = previousOrders.minus(previousReturned);
    const growth = previousRevenue.isZero()
      ? new Prisma.Decimal(0)
      : revenue.minus(previousRevenue).div(previousRevenue).times(100).toDecimalPlaces(2);

    const categoryMap = new Map<string, Prisma.Decimal>();
    for (const row of categoryRows) {
      const name = row.product.category.categoryName;
      categoryMap.set(name, (categoryMap.get(name) ?? decimal(0)).plus(row.lineTotal));
    }
    const categoryBreakdown = Array.from(categoryMap.entries())
      .map(([category_name, amount]) => ({
        category_name,
        revenue: amount.toNumber(),
        percentage: revenue.isZero() ? 0 : amount.div(revenue).times(100).toDecimalPlaces(2).toNumber(),
      }))
      .sort((a, b) => b.revenue - a.revenue);

    return {
      revenue_summary: {
        revenue: revenue.toNumber(),
        growth_rate_vs_previous: growth.toNumber(),
        order_count: orders.length,
        estimated_gross_profit: grossProfit.toNumber(),
        gross_profit_margin: margin.toNumber(),
      },
      category_breakdown: categoryBreakdown,
      inventory_blocks: {
        current_stock_value: 0,
        risk_batches: [],
        action_required_batches: [],
        fefo_distribution: [],
        pending_stocktake_count: 0,
      },
    };
  }

  private async getPreviousPeriodOrders(range: { from: string; to: string }) {
    const duration = (endOfDayVN(range.to).getTime() - startOfDayVN(range.from).getTime()) / 86_400_000;
    const days = Math.max(1, Math.ceil(duration));
    const previousTo = addDays(range.from, -1);
    const previousFrom = addDays(previousTo, -(days - 1));
    const orders = await prisma.order.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: startOfDayVN(previousFrom), lte: endOfDayVN(previousTo) },
      },
      select: { totalAmount: true, exchangeCreditAmount: true },
    });
    return orders.reduce((sum, order) =>
      sum.plus(order.totalAmount.minus(order.exchangeCreditAmount)), decimal(0));
  }

  private async getPreviousPeriodReturns(range: { from: string; to: string }) {
    const duration = (endOfDayVN(range.to).getTime() - startOfDayVN(range.from).getTime()) / 86_400_000;
    const days = Math.max(1, Math.ceil(duration));
    const previousTo = addDays(range.from, -1);
    const previousFrom = addDays(previousTo, -(days - 1));
    const result = await prisma.returnOrder.aggregate({
      where: { status: "COMPLETED", createdAt: { gte: startOfDayVN(previousFrom), lte: endOfDayVN(previousTo) } },
      _sum: { totalRefundAmount: true },
    });
    return decimal(result._sum.totalRefundAmount ?? 0);
  }

  async getOrderHistory(query: OrderHistoryQuery) {
    const range = this.getRange(query);
    const statusWhere = query.status === "ALL" ? {} : { status: query.status };
    const where: Prisma.OrderWhereInput = {
      ...statusWhere,
      ...(query.status === "COMPLETED" || query.status === "ALL"
        ? { completedAt: { gte: startOfDayVN(range.from), lte: endOfDayVN(range.to) } }
        : {}),
      ...(query.payment_method ? { paymentMethod: query.payment_method } : {}),
      ...(query.cashier_id ? { cashierId: query.cashier_id } : {}),
      ...(query.shift_code ? { shift: { shiftCode: query.shift_code } } : {}),
      ...(query.keyword
        ? {
          OR: [
            { orderCode: { contains: query.keyword, mode: "insensitive" } },
            { customer: { OR: [
              { phoneNumber: { contains: query.keyword } },
              { fullName: { contains: query.keyword, mode: "insensitive" } },
            ] } },
          ],
        }
        : {}),
    };

    const [items, totalItems, allForKpi, returns] = await Promise.all([
      prisma.order.findMany({
        where,
        skip: (query.page - 1) * query.page_size,
        take: query.page_size,
        orderBy: { completedAt: "desc" },
        include: {
          customer: { include: { tier: true } },
          cashier: { select: { fullName: true } },
          shift: { select: { shiftCode: true } },
          orderPromotion: { select: { voucherCode: true } },
          returnOrders: { select: { id: true } },
        },
      }),
      prisma.order.count({ where }),
      prisma.order.findMany({
        where: { ...statusWhere, completedAt: { gte: startOfDayVN(range.from), lte: endOfDayVN(range.to) } },
        select: { status: true, totalAmount: true, exchangeCreditAmount: true, returnOrders: { select: { id: true } } },
      }),
      prisma.returnOrder.aggregate({
        where: { createdAt: { gte: startOfDayVN(range.from), lte: endOfDayVN(range.to) }, status: "COMPLETED" },
        _sum: { totalRefundAmount: true },
      }),
    ]);

    const completed = allForKpi.filter((order) => order.status === "COMPLETED");
    const netRevenue = completed.reduce((sum, order) =>
      sum.plus(decimal(order.totalAmount).minus(order.exchangeCreditAmount)), decimal(0))
      .minus(decimal(returns._sum.totalRefundAmount ?? 0));

    return {
      kpi: {
        total_orders: allForKpi.length,
        completed_orders: completed.length,
        draft_orders: allForKpi.filter((order) => order.status === "DRAFT").length,
        cancelled_orders: allForKpi.filter((order) => order.status === "CANCELLED").length,
        net_revenue: netRevenue.toNumber(),
        return_exchange_count: allForKpi.filter((order) => order.returnOrders.length > 0).length,
        return_exchange_amount: decimal(returns._sum.totalRefundAmount ?? 0).negated().toNumber(),
      },
      items: items.map((order) => ({
        order_code: order.orderCode,
        completed_at: order.completedAt,
        customer: order.customer ? {
          name: order.customer.fullName,
          phone: order.customer.phoneNumber,
          is_vip: order.customer.tier.tierCode !== "BRONZE",
        } : null,
        cashier_name: order.cashier.fullName,
        shift_code: order.shift.shiftCode,
        payment_method: order.paymentMethod,
        total_paid: decimal(order.totalAmount).minus(order.exchangeCreditAmount).toNumber(),
        status: order.status,
        tags: [
          ...(order.customer && order.customer.tier.tierCode !== "BRONZE" ? ["VIP"] : []),
          ...(order.orderPromotion?.voucherCode ? ["VOUCHER"] : []),
        ],
      })),
      pagination: { page: query.page, page_size: query.page_size, total_items: totalItems },
    };
  }

  async getOrderDetail(orderCode: string) {
    const order = await prisma.order.findUnique({
      where: { orderCode },
      include: {
        orderDetails: { include: { product: { select: { id: true, productName: true } } } },
        customer: true,
        returnOrders: { include: { details: true } },
      },
    });
    if (!order) throw error(404, "POS_ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
    return {
      order_code: order.orderCode,
      status: order.status,
      completed_at: order.completedAt,
      items: order.orderDetails.map((item) => ({
        product_id: `SP-${String(item.product.id).padStart(3, "0")}`,
        product_name: item.product.productName,
        quantity: item.quantity,
        unit_price: decimal(item.unitPrice).toNumber(),
        allocated_discount: decimal(item.lineDiscount).plus(item.tierDiscount).plus(item.orderDiscount).plus(item.pointsDiscount).toNumber(),
        line_total: decimal(item.lineTotal).toNumber(),
      })),
      payment_summary: {
        subtotal: decimal(order.subtotalAmount).toNumber(),
        total_discount: decimal(order.discountAmount).toNumber(),
        vat_amount: decimal(order.taxAmount).toNumber(),
        total_payable: decimal(order.totalAmount).toNumber(),
        payment_method: order.paymentMethod,
      },
      returns_exchanges: order.returnOrders.map((returnOrder) => ({
        return_code: returnOrder.returnCode,
        status: returnOrder.status,
        refund_amount: decimal(returnOrder.totalRefundAmount).toNumber(),
      })),
    };
  }

  async getEmployeePerformance(employeeCode: string, query: EmployeePerformanceQuery) {
    const user = await prisma.user.findUnique({ where: { employeeCode }, select: { employeeCode: true, fullName: true, status: true } });
    if (!user) throw error(404, "EMPLOYEE_NOT_FOUND", "Không tìm thấy nhân viên");

    const month = query.month ?? todayVN().slice(0, 7);
    const monthFrom = `${month}-01`;
    const nextMonth = new Date(`${month}-01T00:00:00.000+07:00`);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const monthTo = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}-01`;
    const week = query.chart_week;

    const [orders, returns, employee] = await Promise.all([
      prisma.order.findMany({
        where: {
          cashier: { employeeCode },
          status: "COMPLETED",
          completedAt: { gte: startOfDayVN(monthFrom), lt: startOfDayVN(monthTo) },
        },
        select: { totalAmount: true, exchangeCreditAmount: true },
      }),
      prisma.returnOrder.findMany({
        where: {
          processedBy: (await prisma.user.findUnique({ where: { employeeCode }, select: { id: true } }))!.id,
          status: "COMPLETED",
          createdAt: { gte: startOfDayVN(monthFrom), lt: startOfDayVN(monthTo) },
        },
        select: { totalRefundAmount: true },
      }),
      prisma.user.findUniqueOrThrow({ where: { employeeCode }, select: { id: true } }),
    ]);

    const sales = orders.reduce((sum, order) =>
      sum.plus(order.totalAmount.minus(order.exchangeCreditAmount)), decimal(0));
    const refunds = returns.reduce((sum, row) => sum.plus(row.totalRefundAmount), decimal(0));
    const netRevenue = decimal(sales.minus(refunds));
    const returnRate = sales.isZero() ? 0 : refunds.div(sales).times(100).toDecimalPlaces(2).toNumber();

    let chartWeek = week;
    if (!chartWeek) {
      const current = new Date();
      const y = current.getFullYear();
      chartWeek = `${y}-W${String(Math.ceil((((current.getTime() - new Date(y, 0, 1).getTime()) / 86400000) + 1) / 7)).padStart(2, "0")}`;
    }

    const weekStart = this.getIsoWeekStart(chartWeek);
    const chartDays = await Promise.all(Array.from({ length: 7 }, async (_, index) => {
      const date = addDays(weekStart, index);
      const daily = await prisma.order.aggregate({
        where: {
          cashierId: employee.id,
          status: "COMPLETED",
          completedAt: { gte: startOfDayVN(date), lte: endOfDayVN(date) },
        },
        _sum: { totalAmount: true, exchangeCreditAmount: true },
      });
      const dailyRevenue = decimal(daily._sum.totalAmount ?? 0).minus(daily._sum.exchangeCreditAmount ?? 0);
      return {
        day_of_week: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"][index],
        date,
        net_revenue: dailyRevenue.isZero() ? null : dailyRevenue.toNumber(),
      };
    }));

    const nonZero = chartDays.map((day) => day.net_revenue).filter((value): value is number => value !== null);
    const peak = nonZero.length
      ? chartDays.find((day) => day.net_revenue === Math.max(...nonZero))!
      : null;

    return {
      employee_profile: { employee_code: user.employeeCode, full_name: user.fullName, status: user.status },
      kpi: {
        period: month,
        net_revenue: netRevenue.toNumber(),
        completed_orders_count: orders.length,
        return_slips_count: returns.length,
        return_rate_percentage: returnRate,
      },
      daily_net_revenue_chart: {
        week: chartWeek,
        source_note: "Số liệu ghi nhận từ hóa đơn bán tại quầy",
        peak_day: peak ? { day_of_week: peak.day_of_week, net_revenue: peak.net_revenue } : null,
        daily_average: nonZero.length ? Math.round(nonZero.reduce((sum, value) => sum + value, 0) / nonZero.length) : 0,
        series: chartDays,
      },
    };
  }

  private getIsoWeekStart(value: string) {
    const [yearText, weekText] = value.split("-W");
    const year = Number(yearText);
    const week = Number(weekText);
    const jan4 = new Date(Date.UTC(year, 0, 4));
    const day = jan4.getUTCDay() || 7;
    jan4.setUTCDate(jan4.getUTCDate() - day + 1 + (week - 1) * 7);
    return jan4.toISOString().slice(0, 10);
  }
}
