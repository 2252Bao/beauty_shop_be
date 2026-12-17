import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, filterOf, keywordOf, notFound, num, ok, pageArgs, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { addDaysStr, dateOnly, dayVN, endOfDayVN, isoVN, parseDateOnly, startOfDayVN } from "../core/time";
import {
  TIER_ORDER, TIER_PERKS, loyaltySettings, tiersSorted, toTierInfo, type TierCode,
} from "./loyalty-lib";

const phone = z.string().transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10–11 số)"));
const optionalText = z.string().trim().optional();

const customerFields = {
  fullName: z.string().trim().min(1, "Vui lòng nhập họ tên"),
  phoneNumber: phone,
  email: z.union([z.email("Email không hợp lệ"), z.literal("")]).optional(),
  dateOfBirth: optionalText,
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
  address: optionalText,
  skinType: z.enum(["OILY", "COMBINATION", "DRY", "SENSITIVE", "NORMAL"]).optional(),
  note: z.string().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
};
const createSchema = z.object(customerFields);
// Đổi trạng thái chỉ qua activate/deactivate.
const updateSchema = z.object(customerFields).omit({ status: true }).partial();

const loyaltySchema = z.object({
  amountPerPoint: z.number().positive("Tỷ lệ quy đổi điểm phải lớn hơn 0"),
  redemptionValuePerPoint: z.number().positive().optional(),
  tiers: z.array(z.object({
    tier: z.enum(TIER_ORDER),
    minSpend: z.number().min(0),
    discountPercent: z.number().min(0, "% giảm không được âm").max(100, "% giảm tối đa 100").optional(),
  })),
});

const customerInclude = { tier: true } satisfies Prisma.CustomerInclude;
type CustomerRow = Prisma.CustomerGetPayload<{ include: typeof customerInclude }>;

/** `CustomerItem` (phần cơ bản) của FE. */
export function toCustomerBase(c: CustomerRow) {
  return {
    id: c.id,
    customerCode: c.customerCode,
    phoneNumber: c.phoneNumber,
    fullName: c.fullName,
    email: c.email ?? undefined,
    skinType: c.skinType ?? undefined,
    rewardPoints: c.rewardPoints,
    totalSpent: num(c.totalSpent).toFixed(2),
    status: c.status as "ACTIVE" | "INACTIVE",
    tier: toTierInfo(c.tier),
    dateOfBirth: dateOnly(c.dateOfBirth) ?? undefined,
    gender: c.gender ?? undefined,
    address: c.address ?? undefined,
    note: c.note ?? undefined,
    joinedAt: isoVN(c.createdAt).slice(0, 10),
  };
}

function relativeText(d: Date, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (minutes < 5) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return `${Math.floor(days / 30)} tháng trước`;
}

/** Hồ sơ đầy đủ: lịch sử điểm, lịch sử mua (tính từ ORDERS/POINT_HISTORIES). */
export async function toCustomerDetail(c: CustomerRow) {
  const [points, orders] = await Promise.all([
    prisma.pointHistory.findMany({
      where: { customerId: c.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { order: { select: { orderCode: true } }, returnOrder: { select: { returnCode: true } } },
    }),
    prisma.order.findMany({
      where: { customerId: c.id, status: "COMPLETED" },
      orderBy: { completedAt: "desc" },
      include: {
        orderDetails: { include: { product: { include: { brand: true } } }, orderBy: { id: "asc" } },
        returnOrders: { select: { id: true } },
      },
    }),
  ]);
  const describe = (t: string) => ({ EARN: "Tích điểm từ đơn hàng", REDEEM: "Dùng điểm thanh toán", REVOKE: "Thu hồi điểm do trả hàng", ADJUST: "Điều chỉnh điểm" } as Record<string, string>)[t] ?? t;
  const earnedOf = new Map<number, number>();
  for (const p of points) if (p.actionType === "EARN" && p.orderId) earnedOf.set(p.orderId, (earnedOf.get(p.orderId) ?? 0) + p.pointsChanged);
  const brandCount = new Map<string, number>();
  for (const o of orders) for (const l of o.orderDetails) if (l.lineType === "NORMAL") {
    brandCount.set(l.product.brand.brandName, (brandCount.get(l.product.brand.brandName) ?? 0) + l.quantity);
  }
  const last = orders[0];
  return {
    ...toCustomerBase(c),
    completedOrdersCount: orders.length,
    lastOrderCode: last?.orderCode,
    lastOrderText: last?.completedAt ? relativeText(last.completedAt) : undefined,
    favoriteBrands: [...brandCount].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b]) => b).join(", ") || undefined,
    pointHistories: points.map((p) => ({
      id: Number(p.id),
      orderId: p.order?.orderCode,
      returnId: p.returnOrder?.returnCode,
      actionType: p.actionType,
      pointsChanged: p.pointsChanged,
      balanceAfter: p.balanceAfter,
      createdAt: isoVN(p.createdAt),
      description: describe(p.actionType),
    })),
    orderHistories: orders.map((o) => {
      const normal = o.orderDetails.filter((l) => l.lineType === "NORMAL");
      const first = normal[0];
      return {
        orderCode: o.orderCode,
        purchasedAt: isoVN(o.completedAt ?? o.createdAt),
        brandShort: first?.product.brand.brandName ?? "",
        mainProductName: first?.product.productName ?? "",
        subNote: `${normal.length} dòng hàng`,
        totalPaid: num(o.totalAmount),
        pointsEarned: earnedOf.get(o.id) ?? 0,
        status: o.returnOrders.length > 0 ? "RETURNED" : "COMPLETED",
      };
    }),
  };
}

async function findCustomer(code: string): Promise<CustomerRow> {
  const id = /^\d+$/.test(code) ? Number(code) : -1;
  const found = await prisma.customer.findFirst({
    where: { OR: [{ customerCode: { equals: code, mode: "insensitive" } }, { id }] },
    include: customerInclude,
  });
  if (!found) throw notFound("CUS_NOT_FOUND", "Không tìm thấy khách hàng");
  return found;
}

async function assertPhoneUnique(phoneNumber: string, exceptId?: number) {
  const dup = await prisma.customer.findFirst({ where: { phoneNumber, ...(exceptId ? { id: { not: exceptId } } : {}) } });
  if (dup) throw new HttpError(409, "CUS_PHONE_DUPLICATED", "Số điện thoại đã tồn tại");
}

async function loyaltyConfig() {
  const settings = await loyaltySettings();
  const tiers = await tiersSorted();
  return {
    amountPerPoint: settings.earnAmount,
    redemptionValuePerPoint: settings.redeemValue,
    tiers: tiers.map((t) => ({
      tier: t.tierCode as TierCode,
      minSpend: num(t.minSpend),
      tierName: TIER_PERKS[t.tierCode as TierCode]?.tierName ?? t.tierName,
      discountPercent: Math.round(num(t.discountRate) * 10000) / 100,
      perks: TIER_PERKS[t.tierCode as TierCode]?.perks ?? [],
    })),
  };
}

const VIP_TIERS = ["GOLD", "DIAMOND"];
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Doanh thu thuần trong khoảng [from, to]: tiền hàng − giảm giá của đơn COMPLETED (theo completedAt)
 * − tiền hoàn của phiếu trả COMPLETED (theo ngày trả), giống báo cáo doanh thu. Tiền hoàn trừ phần làm tròn,
 * nên đây là số TRƯỚC làm tròn tiền mặt.
 */
async function netRevenueBetween(from: Date, to: Date, customerWhere?: Prisma.CustomerWhereInput): Promise<number> {
  const [sales, refunds] = await Promise.all([
    prisma.order.aggregate({
      where: { status: "COMPLETED", completedAt: { gte: from, lte: to }, ...(customerWhere ? { customer: customerWhere } : {}) },
      _sum: { subtotalAmount: true, discountAmount: true },
    }),
    prisma.returnOrder.aggregate({
      where: { status: "COMPLETED", createdAt: { gte: from, lte: to }, ...(customerWhere ? { originalOrder: { customer: customerWhere } } : {}) },
      _sum: { totalRefundAmount: true, roundingAdjustment: true },
    }),
  ]);
  return num(sales._sum.subtotalAmount) - num(sales._sum.discountAmount)
    - (num(refunds._sum.totalRefundAmount) - num(refunds._sum.roundingAdjustment));
}

/** GET /customers/summary. Tỷ lệ doanh thu VIP chỉ trả cho người có quyền REPORT_REVENUE. */
async function customerSummary(now: Date, canSeeRevenue: boolean) {
  const today = dayVN(now);
  const monthStart = startOfDayVN(`${today.slice(0, 7)}-01`);
  const vipWhere: Prisma.CustomerWhereInput = { tier: { tierCode: { in: VIP_TIERS } } };
  const [totalCustomers, beforeThisMonth, vipCustomers, inactiveCustomers, points, settings] = await Promise.all([
    prisma.customer.count(),
    prisma.customer.count({ where: { createdAt: { lt: monthStart } } }),
    prisma.customer.count({ where: vipWhere }),
    prisma.customer.count({ where: { status: "INACTIVE" } }),
    prisma.customer.aggregate({ where: { status: "ACTIVE" }, _sum: { rewardPoints: true } }),
    loyaltySettings(),
  ]);
  const totalRewardPoints = points._sum.rewardPoints ?? 0;
  const summary: Record<string, unknown> = {
    totalCustomers,
    newThisMonth: totalCustomers - beforeThisMonth,
    // So với số khách cuối tháng trước; null khi tháng trước chưa có khách
    growthPercent: beforeThisMonth > 0 ? round1(((totalCustomers - beforeThisMonth) / beforeThisMonth) * 100) : null,
    vipCustomers,
    totalRewardPoints,
    rewardPointsValue: totalRewardPoints * settings.redeemValue,
    inactiveCustomers,
  };
  if (canSeeRevenue) {
    const from = startOfDayVN(addDaysStr(today, -29));
    const to = endOfDayVN(today);
    const [netRevenue30Days, vipNetRevenue30Days] = await Promise.all([
      netRevenueBetween(from, to),
      netRevenueBetween(from, to, vipWhere),
    ]);
    summary.netRevenue30Days = netRevenue30Days;
    summary.vipNetRevenue30Days = vipNetRevenue30Days;
    summary.vipRevenueSharePercent = netRevenue30Days > 0 ? round1((vipNetRevenue30Days / netRevenue30Days) * 100) : null;
  }
  return summary;
}

export const customerRoutes: Route[] = [
  {
    method: "GET",
    path: "/customers",
    permission: "CUSTOMER_VIEW",
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const phoneExact = (query.get("phone") ?? "").replace(/\s+/g, "");
      const tierId = Number(query.get("tierId")) || null;
      const status = filterOf(query, "status");
      const sortBy = query.get("sortBy");
      const tierCode = tierId ? TIER_ORDER[tierId - 1] : null;
      const where: Prisma.CustomerWhereInput = {
        ...(kw ? {
          OR: [
            { customerCode: { contains: kw, mode: "insensitive" } },
            { phoneNumber: { contains: kw } },
            { fullName: { contains: kw, mode: "insensitive" } },
            { email: { contains: kw, mode: "insensitive" } },
          ],
        } : {}),
        ...(phoneExact ? { phoneNumber: phoneExact } : {}),
        ...(tierCode ? { tier: { tierCode } } : {}),
        ...(status ? { status } : {}),
      };
      const orderBy: Prisma.CustomerOrderByWithRelationInput[] =
        sortBy === "SPENT_ASC" ? [{ totalSpent: "asc" }] : sortBy === "POINTS_DESC" ? [{ rewardPoints: "desc" }] : [{ totalSpent: "desc" }];
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.customer.findMany({ where, include: customerInclude, orderBy: [...orderBy, { id: "asc" }], skip, take }),
        prisma.customer.count({ where }),
      ]);
      return ok({ items: rows.map(toCustomerBase), page, pageSize, totalItems }, "Lấy danh sách khách hàng thành công");
    },
  },
  {
    method: "POST",
    path: "/customers",
    permission: "CUSTOMER_EDIT",
    handler: async ({ body, permissions }) => {
      const input = parseBody(createSchema, body);
      if (input.status === "INACTIVE" && !permissions.includes("CUSTOMER_LOCK")) {
        throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn không có quyền tạo hồ sơ ở trạng thái ngừng hoạt động");
      }
      await assertPhoneUnique(input.phoneNumber);
      const bronze = await prisma.customerTier.findFirstOrThrow({ where: { tierCode: "BRONZE" } });
      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.customer.create({
          data: {
            customerCode: `TMP-${Date.now()}`,
            phoneNumber: input.phoneNumber,
            fullName: input.fullName,
            email: input.email || null,
            dateOfBirth: input.dateOfBirth ? parseDateOnly(input.dateOfBirth) : null,
            gender: input.gender ?? "FEMALE",
            address: input.address || null,
            skinType: input.skinType ?? "COMBINATION",
            note: input.note || null,
            tierId: bronze.id,
            status: input.status ?? "ACTIVE",
          },
        });
        return tx.customer.update({
          where: { id: row.id },
          data: { customerCode: `KH${String(row.id).padStart(4, "0")}` },
          include: customerInclude,
        });
      });
      return ok({ ...toCustomerBase(created), completedOrdersCount: 0, pointHistories: [], orderHistories: [] }, "Thêm khách hàng thành công", 201);
    },
  },
  {
    // Thẻ thống kê trang khách hàng. Đặt trước `/customers/:code` để "summary" không bị hiểu là mã khách.
    method: "GET",
    path: "/customers/summary",
    permission: "CUSTOMER_VIEW",
    handler: async ({ permissions, now }) => ok(await customerSummary(now, permissions.includes("REPORT_REVENUE")),
      "Lấy thống kê khách hàng thành công"),
  },
  {
    method: "GET",
    path: "/customers/:code",
    permission: "CUSTOMER_VIEW",
    handler: async ({ params }) => ok(await toCustomerDetail(await findCustomer(params.code))),
  },
  {
    method: "PUT",
    path: "/customers/:code",
    permission: "CUSTOMER_EDIT",
    handler: async ({ params, body }) => {
      const input = parseBody(updateSchema, body);
      const target = await findCustomer(params.code);
      if (input.phoneNumber) await assertPhoneUnique(input.phoneNumber, target.id);
      const updated = await prisma.customer.update({
        where: { id: target.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.phoneNumber !== undefined ? { phoneNumber: input.phoneNumber } : {}),
          ...(input.email !== undefined ? { email: input.email || null } : {}),
          ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth ? parseDateOnly(input.dateOfBirth) : null } : {}),
          ...(input.gender !== undefined ? { gender: input.gender } : {}),
          ...(input.address !== undefined ? { address: input.address || null } : {}),
          ...(input.skinType !== undefined ? { skinType: input.skinType } : {}),
          ...(input.note !== undefined ? { note: input.note || null } : {}),
        },
        include: customerInclude,
      });
      return ok(await toCustomerDetail(updated), "Cập nhật khách hàng thành công");
    },
  },
  ...(["activate", "deactivate"] as const).map((action): Route => ({
    method: "POST",
    path: `/customers/:code/${action}`,
    permission: "CUSTOMER_LOCK",
    handler: async ({ params }) => {
      const target = await findCustomer(params.code);
      const updated = await prisma.customer.update({
        where: { id: target.id },
        data: { status: action === "activate" ? "ACTIVE" : "INACTIVE" },
        include: customerInclude,
      });
      return ok(await toCustomerDetail(updated),
        action === "activate" ? "Đã kích hoạt lại hồ sơ khách hàng" : "Đã ngừng hoạt động hồ sơ khách hàng");
    },
  })),
  {
    method: "GET",
    path: "/loyalty-config",
    handler: async () => ok(await loyaltyConfig(), "Lấy cấu hình tích điểm thành công"),
  },
  {
    method: "PUT",
    path: "/loyalty-config",
    permission: "LOYALTY_CONFIG",
    handler: async ({ body, user, ip }) => {
      const input = parseBody(loyaltySchema, body);
      const spend = (code: string) => input.tiers.find((t) => t.tier === code)?.minSpend;
      const [b, s, g, d] = TIER_ORDER.map(spend);
      if (b !== 0 || s === undefined || g === undefined || d === undefined || !(s > 0 && s < g && g < d)) {
        throw new HttpError(422, "CUS_TIER_SPEND_INVALID", "Mức chi tiêu của hạng sau phải lớn hơn hạng trước (hạng Đồng = 0)");
      }
      const before = await loyaltyConfig();
      await prisma.$transaction(async (tx) => {
        const upsert = (key: string, value: string, description: string) => tx.systemSetting.upsert({
          where: { settingKey: key },
          create: { settingKey: key, settingValue: value, description, updatedBy: user.id },
          update: { settingValue: value, updatedBy: user.id },
        });
        await upsert("POINT_EARN_AMOUNT", String(input.amountPerPoint), "Số tiền (đ) khách trả để được 1 điểm");
        if (input.redemptionValuePerPoint) {
          await upsert("POINT_REDEEM_VALUE", String(input.redemptionValuePerPoint), "Giá trị 1 điểm khi đổi (đ)");
        }
        // min_spend là UNIQUE: đặt tạm giá trị âm trước rồi mới ghi giá trị thật để tránh trùng giữa chừng.
        const tiers = await tx.customerTier.findMany();
        for (const t of tiers) await tx.customerTier.update({ where: { id: t.id }, data: { minSpend: -t.id } });
        for (const t of tiers) {
          const sent = input.tiers.find((x) => x.tier === t.tierCode);
          await tx.customerTier.update({
            where: { id: t.id },
            data: {
              minSpend: spend(t.tierCode) ?? num(before.tiers.find((x) => x.tier === t.tierCode)?.minSpend),
              ...(sent?.discountPercent !== undefined ? { discountRate: sent.discountPercent / 100 } : {}),
            },
          });
        }
        await writeAudit(tx, user, {
          action: "UPDATE_LOYALTY_TIERS",
          module: "CUSTOMER",
          entityType: "LOYALTY_CONFIG",
          details: {
            before: Object.fromEntries(before.tiers.map((t) => [t.tier, `${t.minSpend}/${t.discountPercent}%`])),
            after: Object.fromEntries(input.tiers.map((t) => [t.tier, `${t.minSpend}/${t.discountPercent ?? "-"}%`])),
          },
        }, ip);
      });
      return ok(await loyaltyConfig(), "Lưu cấu hình thành công");
    },
  },
];
