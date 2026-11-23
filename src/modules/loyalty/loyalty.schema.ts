import { z } from "zod";
import { TIER_ORDER } from "./loyalty.logic";

// Contract UC-CUS-09. Kiểu dữ liệu sai/thiếu → 422 COMMON_VALIDATION_FAILED.
// Giá trị sai nghiệp vụ (tỷ lệ ≤ 0, hạng không tăng dần...) do service kiểm và trả CUS_POINT_RATE_INVALID / CUS_TIER_SPEND_INVALID.
export const updateLoyaltyConfigSchema = z.object({
  amountPerPoint: z.number("Tỷ lệ quy đổi điểm là bắt buộc"),
  tiers: z
    .array(
      z.object({
        tier: z.enum(TIER_ORDER, "Hạng thẻ phải là BRONZE, SILVER, GOLD hoặc DIAMOND"),
        minSpend: z.number("Mức chi tiêu là bắt buộc"),
      }),
    )
    .min(1, "Cần cấu hình hạng thẻ")
    .max(TIER_ORDER.length, "Tối đa 4 hạng thẻ"),
});

export type UpdateLoyaltyConfigInput = z.infer<typeof updateLoyaltyConfigSchema>;
