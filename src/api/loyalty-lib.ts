import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { num } from "../core/http";

type Db = Prisma.TransactionClient | typeof prisma;

export const TIER_ORDER = ["BRONZE", "SILVER", "GOLD", "DIAMOND"] as const;
export type TierCode = (typeof TIER_ORDER)[number];

export const TIER_NAMES: Record<TierCode, string> = {
  BRONZE: "Hạng Đồng",
  SILVER: "Hạng Bạc",
  GOLD: "Hạng Vàng",
  DIAMOND: "Hạng Kim Cương",
};

/** Quyền lợi hiển thị của từng hạng (chỉ để hiện, không ảnh hưởng tính giá). */
export const TIER_PERKS: Record<TierCode, { tierName: string; perks: string[] }> = {
  BRONZE: { tierName: "Hạng ĐỒNG", perks: ["Voucher sinh nhật 50.000 đ", "Đổi trả theo chính sách chung của cửa hàng", "Nhận thông báo Flash sale qua Zalo OA"] },
  SILVER: { tierName: "Hạng BẠC", perks: ["Giảm 5% đơn hàng trong tháng sinh nhật", "Giảm 5% mọi đơn hàng (tầng 2)", "Freeship đơn bán lẻ nội thành TP.HCM"] },
  GOLD: { tierName: "Hạng VÀNG", perks: ["Giảm 10% hóa đơn tháng sinh nhật", "Miễn phí soi da & phác đồ định kỳ", "Giảm 8% mọi đơn hàng (tầng 2)"] },
  DIAMOND: { tierName: "Hạng KIM CƯƠNG", perks: ["Chăm sóc da chuyên sâu 1 lần/quý", "Vé mời Private Launch mỹ phẩm mới", "Dedicated Skincare Specialist tư vấn riêng", "Giảm 12% mọi đơn hàng (tầng 2)"] },
};

export interface LoyaltySettings {
  earnAmount: number;
  redeemValue: number;
  maxRedeemPercent: number;
}

export async function readSettings(db: Db = prisma): Promise<Record<string, string>> {
  const rows = await db.systemSetting.findMany();
  return Object.fromEntries(rows.map((r) => [r.settingKey, r.settingValue]));
}

/** Tham số điểm đọc từ SYSTEM_SETTINGS (DATABASE.md mục 7). */
export async function loyaltySettings(db: Db = prisma): Promise<LoyaltySettings> {
  const s = await readSettings(db);
  const n = (key: string, fallback: number) => {
    const v = Number(s[key]);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    earnAmount: n("POINT_EARN_AMOUNT", 10000),
    redeemValue: n("POINT_REDEEM_VALUE", 100),
    maxRedeemPercent: n("POINT_MAX_REDEEM_PERCENT", 50),
  };
}

export async function tiersSorted(db: Db = prisma) {
  const tiers = await db.customerTier.findMany();
  return tiers.sort((a, b) => TIER_ORDER.indexOf(a.tierCode as TierCode) - TIER_ORDER.indexOf(b.tierCode as TierCode));
}

export const tierRank = (code: string) => TIER_ORDER.indexOf(code as TierCode) + 1;

/** Hạng theo tổng chi tiêu (luật 45): hạng có mốc cao nhất không vượt quá chi tiêu. */
export async function tierForSpend(db: Db, totalSpent: number) {
  const tiers = await tiersSorted(db);
  let picked = tiers[0];
  for (const t of tiers) if (totalSpent >= num(t.minSpend) && num(t.minSpend) >= num(picked.minSpend)) picked = t;
  return picked;
}

/** `CustomerTierInfo` của FE. */
export function toTierInfo(t: { id: number; tierCode: string; tierName: string; discountRate: unknown }) {
  return { id: tierRank(t.tierCode) || t.id, tierCode: t.tierCode, tierName: t.tierName, discountRate: num(t.discountRate).toFixed(2) };
}

/** Ghi một dòng POINT_HISTORIES và cập nhật số dư điểm. Trả số dư mới. */
export async function recordPoints(db: Db, customerId: number, entry: {
  actionType: "EARN" | "REDEEM" | "REVOKE" | "ADJUST";
  pointsChanged: number;
  orderId?: number;
  returnId?: number;
}): Promise<number> {
  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  if (entry.pointsChanged === 0) return customer.rewardPoints;
  const balance = Math.max(0, customer.rewardPoints + entry.pointsChanged);
  await db.customer.update({ where: { id: customerId }, data: { rewardPoints: balance } });
  await db.pointHistory.create({
    data: {
      customerId,
      orderId: entry.orderId ?? null,
      returnId: entry.returnId ?? null,
      actionType: entry.actionType,
      pointsChanged: entry.pointsChanged,
      balanceAfter: balance,
    },
  });
  return balance;
}

/** Chính sách đổi trả mặc định (chỉ còn thời hạn). Tạo nếu chưa có. */
export async function defaultPolicy(db: Db = prisma) {
  const found = (await db.returnPolicy.findFirst({ where: { isDefault: true } })) ?? (await db.returnPolicy.findFirst({ orderBy: { id: "asc" } }));
  if (found) return found;
  return db.returnPolicy.create({ data: { policyName: "Tiêu chuẩn 7 ngày", maxReturnDays: 7, isDefault: true, status: "ACTIVE" } });
}
