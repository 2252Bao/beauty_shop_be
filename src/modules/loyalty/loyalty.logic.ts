/**
 * Quy tắc tích điểm, rút ra từ API contract (các ví dụ POS) và DATABASE.md.
 * Toàn bộ là hàm thuần (không đụng DB) để dễ kiểm thử.
 */

export const TIER_ORDER = ["BRONZE", "SILVER", "GOLD", "DIAMOND"] as const;
export type TierCode = (typeof TIER_ORDER)[number];

export const DEFAULT_AMOUNT_PER_POINT = 10_000; // DATABASE.md: POINT_EARN_AMOUNT
export const DEFAULT_REDEEM_VALUE = 1_000; // contract POS: 20 điểm = 20.000đ → 1 điểm = 1.000đ
export const DEFAULT_MAX_REDEEM_PERCENT = 50; // DATABASE.md: POINT_MAX_REDEEM_PERCENT

/** Điểm tích được từ số tiền khách thực trả, làm tròn xuống. Contract: 720.500đ / 100.000đ = 7 điểm. */
export function earnedPoints(amount: number, amountPerPoint: number): number {
  if (!(amount > 0) || !(amountPerPoint > 0)) return 0;
  return Math.floor(amount / amountPerPoint);
}

/** Điểm bị thu hồi khi trả hàng: theo tiền hoàn, không vượt số dư (điểm khả dụng không được âm). */
export function revokedPoints(refundAmount: number, amountPerPoint: number, balance: number): number {
  return Math.min(Math.max(0, balance), earnedPoints(refundAmount, amountPerPoint));
}

export const pointsToMoney = (points: number, redeemValue: number): number => points * redeemValue;

/** Số điểm tối đa được dùng cho một đơn: không vượt số dư và không vượt X% giá trị đơn. */
export function maxRedeemablePoints(p: {
  balance: number;
  orderTotal: number;
  redeemValue: number;
  maxPercent: number;
}): number {
  if (!(p.redeemValue > 0)) return 0;
  const byOrder = Math.floor((p.orderTotal * p.maxPercent) / 100 / p.redeemValue);
  return Math.max(0, Math.min(p.balance, byOrder));
}

/** Hạng cao nhất mà tổng chi tiêu đạt được. `tiersAscending` đã xếp theo minSpend tăng dần. */
export function tierForSpend<T extends { minSpend: number }>(totalSpent: number, tiersAscending: T[]): T {
  let result = tiersAscending[0];
  for (const t of tiersAscending) {
    if (totalSpent >= t.minSpend) result = t;
  }
  return result;
}

export function isValidAmountPerPoint(v: number): boolean {
  return Number.isInteger(v) && v > 0 && v <= 1_000_000_000;
}

/**
 * Kiểm tra cấu hình hạng thẻ. Trả về thông báo lỗi, hoặc null nếu hợp lệ.
 * Quy tắc: đủ 4 hạng, BRONZE = 0, mức chi tiêu tăng dần BRONZE < SILVER < GOLD < DIAMOND.
 */
export function checkTierConfig(tiers: { tier: string; minSpend: number }[]): string | null {
  const codes = tiers.map((t) => t.tier);
  const hasAll = TIER_ORDER.every((c) => codes.includes(c));
  if (tiers.length !== TIER_ORDER.length || !hasAll) {
    return "Cấu hình phải có đủ 4 hạng BRONZE, SILVER, GOLD, DIAMOND, mỗi hạng một lần";
  }
  const spend = new Map(tiers.map((t) => [t.tier, t.minSpend]));
  for (const code of TIER_ORDER) {
    const v = spend.get(code) as number;
    if (!Number.isFinite(v) || v < 0 || v > 999_999_999_999) return "Mức chi tiêu không hợp lệ";
  }
  if (spend.get("BRONZE") !== 0) return "Hạng BRONZE phải có mức chi tiêu bằng 0";
  for (let i = 1; i < TIER_ORDER.length; i++) {
    if (!((spend.get(TIER_ORDER[i]) as number) > (spend.get(TIER_ORDER[i - 1]) as number))) {
      return "Mức chi tiêu của hạng sau phải lớn hơn hạng trước";
    }
  }
  return null;
}
