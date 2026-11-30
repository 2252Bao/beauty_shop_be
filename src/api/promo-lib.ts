import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { num, numOrNull } from "../core/http";
import { isoVN } from "../core/time";
import type { Promotion as DomainPromotion } from "../domain/pricing";
import type { PromotionPhase, PromotionRecord, PromotionView } from "../types/promotions";
import { TIER_ORDER, TIER_PERKS, type TierCode } from "./loyalty-lib";

type Db = Prisma.TransactionClient | typeof prisma;

export const promotionInclude = {
  items: true,
  brands: true,
  categories: true,
  steps: { orderBy: { minOrderValue: "asc" } },
  customer: { select: { fullName: true } },
  minTier: true,
} satisfies Prisma.PromotionInclude;
type PromotionRow = Prisma.PromotionGetPayload<{ include: typeof promotionInclude }>;

/** Cột TIME ↔ "HH:MM". */
export const timeToHHMM = (d: Date | null) => (d ? d.toISOString().slice(11, 16) : null);
export const hhmmToTime = (s: string | null | undefined) => (s ? new Date(`1970-01-01T${s}:00.000Z`) : null);

/** `PromotionRecord` của FE. `minTierId` là thứ hạng (1 = BRONZE … 4 = DIAMOND) như mock. */
export function toRecord(p: PromotionRow): PromotionRecord & { minTierCode: string | null; customerName: string | null } {
  return {
    id: p.id,
    promotionName: p.promotionName,
    description: p.description,
    promotionType: p.promotionType as PromotionRecord["promotionType"],
    status: p.status as PromotionRecord["status"],
    voucherCode: p.voucherCode,
    customerId: p.customerId,
    applyScope: p.applyScope as PromotionRecord["applyScope"],
    discountType: p.discountType as PromotionRecord["discountType"],
    discountValue: numOrNull(p.discountValue),
    maxDiscountAmount: numOrNull(p.maxDiscountAmount),
    fixedPrice: numOrNull(p.fixedPrice),
    comboPrice: numOrNull(p.comboPrice),
    buyQuantity: p.buyQuantity,
    isRepeatable: p.isRepeatable,
    minOrderValue: num(p.minOrderValue),
    minTierId: p.minTier ? TIER_ORDER.indexOf(p.minTier.tierCode as TierCode) + 1 : null,
    startAt: isoVN(p.startAt),
    endAt: isoVN(p.endAt),
    dailyStartTime: timeToHHMM(p.dailyStartTime),
    dailyEndTime: timeToHHMM(p.dailyEndTime),
    weekdays: p.weekdays,
    maxQuantity: p.maxQuantity,
    usageLimit: p.usageLimit,
    limitPerCustomer: p.limitPerCustomer,
    createdBy: p.createdBy,
    createdAt: isoVN(p.createdAt),
    updatedAt: isoVN(p.updatedAt),
    items: p.items.map((i) => ({ productId: i.productId, role: i.role as "TARGET", quantity: i.quantity })),
    brandIds: p.brands.map((b) => b.brandId),
    categoryIds: p.categories.map((c) => c.categoryId),
    steps: p.steps.map((s) => ({
      id: s.id,
      minOrderValue: num(s.minOrderValue),
      discountType: s.discountType as "PERCENT" | "FIXED_AMOUNT",
      discountValue: num(s.discountValue),
      maxDiscountAmount: numOrNull(s.maxDiscountAmount),
    })),
    minTierCode: p.minTier?.tierCode ?? null,
    customerName: p.customer?.fullName ?? null,
  };
}

export async function loadPromotions(db: Db = prisma, where: Prisma.PromotionWhereInput = {}) {
  const rows = await db.promotion.findMany({ where, include: promotionInclude, orderBy: { id: "desc" } });
  return rows.map(toRecord);
}

/** Sắp diễn ra / đang chạy / đã kết thúc theo thời gian (không lưu). */
export function phaseOf(p: Pick<PromotionRecord, "startAt" | "endAt">, now: Date): PromotionPhase {
  const t = now.getTime();
  if (t < new Date(p.startAt).getTime()) return "UPCOMING";
  if (t > new Date(p.endAt).getTime()) return "ENDED";
  return "RUNNING";
}

export interface UsageIndex {
  used: Map<number, number>;
  byCustomer: Map<number, Map<number, number>>;
  sold: Map<number, number>;
}

/**
 * Lượt dùng đếm từ ORDERS.order_promotion_id và ORDER_DETAILS.line_promotion_id của đơn COMPLETED
 * (KHUYEN_MAI.md mục 3.6: không có bảng PROMOTION_USAGES).
 */
export async function buildUsageIndex(db: Db = prisma): Promise<UsageIndex> {
  const orders = await db.order.findMany({
    where: {
      status: "COMPLETED",
      OR: [{ orderPromotionId: { not: null } }, { orderDetails: { some: { linePromotionId: { not: null } } } }],
    },
    select: {
      customerId: true,
      orderPromotionId: true,
      orderDetails: { where: { linePromotionId: { not: null } }, select: { linePromotionId: true, lineType: true, quantity: true } },
    },
  });
  const used = new Map<number, number>();
  const byCustomer = new Map<number, Map<number, number>>();
  const sold = new Map<number, number>();
  for (const o of orders) {
    const ids = new Set<number>();
    if (o.orderPromotionId !== null) ids.add(o.orderPromotionId);
    for (const l of o.orderDetails) {
      const id = l.linePromotionId as number;
      ids.add(id);
      if (l.lineType === "NORMAL") sold.set(id, (sold.get(id) ?? 0) + l.quantity);
    }
    for (const id of ids) {
      used.set(id, (used.get(id) ?? 0) + 1);
      if (o.customerId !== null) {
        const per = byCustomer.get(id) ?? new Map<number, number>();
        per.set(o.customerId, (per.get(o.customerId) ?? 0) + 1);
        byCustomer.set(id, per);
      }
    }
  }
  return { used, byCustomer, sold };
}

export function toView(p: ReturnType<typeof toRecord>, now: Date, usage: UsageIndex): PromotionView {
  const { minTierCode, customerName, ...record } = p;
  const usedCount = usage.used.get(p.id) ?? 0;
  return {
    ...record,
    phase: phaseOf(p, now),
    usedCount,
    locked: usedCount > 0,
    minTierName: minTierCode ? TIER_PERKS[minTierCode as TierCode]?.tierName ?? minTierCode : null,
    customerName,
  };
}

/** Bản ghi → kiểu của `domain/pricing`, kèm lượt dùng của khách hiện tại. */
export function toDomainPromotions(promotions: PromotionRecord[], customerId: number | null, usage: UsageIndex): DomainPromotion[] {
  return promotions.map((p) => ({
    id: p.id,
    name: p.promotionName,
    type: p.promotionType,
    status: p.status,
    voucherCode: p.voucherCode,
    customerId: p.customerId,
    applyScope: p.applyScope,
    brandIds: p.brandIds,
    categoryIds: p.categoryIds,
    discountType: p.discountType,
    discountValue: p.discountValue,
    maxDiscountAmount: p.maxDiscountAmount,
    fixedPrice: p.fixedPrice,
    comboPrice: p.comboPrice,
    buyQuantity: p.buyQuantity,
    isRepeatable: p.isRepeatable,
    minOrderValue: p.minOrderValue,
    minTierRank: p.minTierId,
    startAt: new Date(p.startAt),
    endAt: new Date(p.endAt),
    // Giờ vàng so theo giờ địa phương của máy chủ trong domain → hằng số giờ VN
    dailyStart: p.dailyStartTime,
    dailyEnd: p.dailyEndTime,
    weekdays: p.weekdays ? p.weekdays.split(",").map(Number) : null,
    usageLimit: p.usageLimit,
    limitPerCustomer: p.limitPerCustomer,
    maxQuantity: p.maxQuantity,
    items: p.items,
    steps: p.steps.map((s) => ({
      minOrderValue: s.minOrderValue, discountType: s.discountType, discountValue: s.discountValue, maxDiscountAmount: s.maxDiscountAmount,
    })),
    usedCount: usage.used.get(p.id) ?? 0,
    usedByCustomer: customerId === null ? 0 : (usage.byCustomer.get(p.id)?.get(customerId) ?? 0),
    soldQuantity: usage.sold.get(p.id) ?? 0,
  }));
}
