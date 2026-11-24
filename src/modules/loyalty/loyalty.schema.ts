import { z } from "zod";

const tierCodes = ["BRONZE", "SILVER", "GOLD", "DIAMOND"] as const;

export const loyaltyConfigSchema = z.object({
  amountPerPoint: z.number().finite().positive(),
  tiers: z.array(z.object({
    tier: z.enum(tierCodes),
    minSpend: z.number().finite().nonnegative(),
  })).length(tierCodes.length),
}).superRefine((data, ctx) => {
  const tierByCode = new Map(data.tiers.map((tier) => [tier.tier, tier]));
  for (const code of tierCodes) {
    if (!tierByCode.has(code)) {
      ctx.addIssue({ code: "custom", message: `Thiếu hạng ${code}`, path: ["tiers"] });
    }
  }
  if (data.tiers[0]?.tier !== "BRONZE" || data.tiers[0]?.minSpend !== 0) {
    ctx.addIssue({ code: "custom", message: "Hạng BRONZE phải có mức chi tiêu bằng 0", path: ["tiers"] });
  }
  for (let index = 1; index < data.tiers.length; index += 1) {
    if (data.tiers[index].minSpend <= data.tiers[index - 1].minSpend) {
      ctx.addIssue({ code: "custom", message: "Mức chi tiêu của hạng sau phải lớn hơn hạng trước", path: ["tiers"] });
      break;
    }
  }
});

export type LoyaltyConfigInput = z.infer<typeof loyaltyConfigSchema>;
