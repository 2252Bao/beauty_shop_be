import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import type { LoyaltyConfigInput } from "./loyalty.schema";

const AMOUNT_PER_POINT_KEY = "LOYALTY_AMOUNT_PER_POINT";

function createLoyaltyError(errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode: 422, errorCode });
}

function serializeConfig(input: LoyaltyConfigInput) {
  return {
    amountPerPoint: input.amountPerPoint,
    tiers: [...input.tiers].sort((a, b) => a.minSpend - b.minSpend),
  };
}

export class LoyaltyService {
  async updateConfig(input: LoyaltyConfigInput, updatedBy: number) {
    const config = serializeConfig(input);
    const maxDecimal = new Prisma.Decimal("999999999999.99");
    if (new Prisma.Decimal(config.amountPerPoint).greaterThan(maxDecimal)) {
      throw createLoyaltyError("CUS_POINT_RATE_INVALID", "Tỷ lệ quy đổi điểm không hợp lệ");
    }

    const requiredCodes = ["BRONZE", "SILVER", "GOLD", "DIAMOND"];
    if (config.tiers.some((tier) => new Prisma.Decimal(tier.minSpend).greaterThan(maxDecimal))) {
      throw createLoyaltyError("CUS_TIER_SPEND_INVALID", "Mức chi tiêu của hạng sau phải lớn hơn hạng trước");
    }

    await prisma.$transaction(async (tx) => {
      const existingTiers = await tx.customerTier.findMany({
        where: { tierCode: { in: requiredCodes } },
        select: { id: true, tierCode: true, minSpend: true },
      });
      if (existingTiers.length !== requiredCodes.length) {
        throw Object.assign(new Error("Cần cấu hình đủ bốn hạng thẻ trước khi cập nhật"), {
          statusCode: 500,
          errorCode: "CUS_TIER_NOT_CONFIGURED",
        });
      }

      const byCode = new Map(existingTiers.map((tier) => [tier.tierCode, tier]));
      for (const [index, tierCode] of requiredCodes.entries()) {
        const tier = byCode.get(tierCode)!;
        await tx.customerTier.update({
          where: { id: tier.id },
          data: { minSpend: new Prisma.Decimal(-(tier.id + 1)) },
        });
      }

      for (const tier of config.tiers) {
        await tx.customerTier.update({
          where: { id: byCode.get(tier.tier)!.id },
          data: { minSpend: new Prisma.Decimal(tier.minSpend) },
        });
      }

      await tx.systemSetting.upsert({
        where: { settingKey: AMOUNT_PER_POINT_KEY },
        update: {
          settingValue: String(config.amountPerPoint),
          description: "Số tiền VND quy đổi thành một điểm thưởng",
          updatedBy,
        },
        create: {
          settingKey: AMOUNT_PER_POINT_KEY,
          settingValue: String(config.amountPerPoint),
          description: "Số tiền VND quy đổi thành một điểm thưởng",
          updatedBy,
        },
      });
    });

    return config;
  }
}
