import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import {
  checkTierConfig,
  DEFAULT_AMOUNT_PER_POINT,
  DEFAULT_MAX_REDEEM_PERCENT,
  DEFAULT_REDEEM_VALUE,
  earnedPoints,
  isValidAmountPerPoint,
  maxRedeemablePoints,
  pointsToMoney,
  revokedPoints,
  TIER_ORDER,
  tierForSpend,
} from "./loyalty.logic";
import type { UpdateLoyaltyConfigInput } from "./loyalty.schema";

type Tx = Prisma.TransactionClient;

const KEY_EARN = "POINT_EARN_AMOUNT";
const KEY_REDEEM_VALUE = "POINT_REDEEM_VALUE";
const KEY_MAX_PERCENT = "POINT_MAX_REDEEM_PERCENT";

async function readNumberSetting(db: Tx, key: string, fallback: number): Promise<number> {
  const s = await db.systemSetting.findUnique({ where: { settingKey: key } });
  const n = Number(s?.settingValue);
  return s && Number.isFinite(n) && n > 0 ? n : fallback;
}

export class LoyaltyService {
  // ═════════════════ UC-CUS-09: cấu hình quy định tích điểm và hạng thẻ ═════════════════

  async getConfig(db: Tx = prisma) {
    const amountPerPoint = await readNumberSetting(db, KEY_EARN, DEFAULT_AMOUNT_PER_POINT);
    const rows = await db.customerTier.findMany({ orderBy: { minSpend: "asc" } });
    return {
      amountPerPoint,
      tiers: rows.map((r) => ({ tier: r.tierCode, minSpend: Number(r.minSpend) })),
    };
  }

  /** Cấu hình mới chỉ áp dụng cho giao dịch phát sinh sau khi lưu: không tính lại điểm hay hạng của khách cũ. */
  async updateConfig(input: UpdateLoyaltyConfigInput, ctx: AuditContext) {
    if (!isValidAmountPerPoint(input.amountPerPoint)) {
      throw new AppError(422, "CUS_POINT_RATE_INVALID", "Tỷ lệ quy đổi điểm không hợp lệ", "amountPerPoint");
    }
    const tierError = checkTierConfig(input.tiers);
    if (tierError) throw new AppError(422, "CUS_TIER_SPEND_INVALID", tierError, "tiers");

    return prisma.$transaction(async (tx) => {
      const before = await this.getConfig(tx);

      const rows = await tx.customerTier.findMany({ where: { tierCode: { in: Array.from(TIER_ORDER) } } });
      if (rows.length !== TIER_ORDER.length) {
        throw new AppError(500, "CUS_TIER_NOT_CONFIGURED", "Hệ thống chưa có đủ 4 hạng thẻ, vui lòng chạy seed dữ liệu hạng thẻ");
      }

      // min_spend là UNIQUE: nếu đổi thẳng, mốc mới có thể trùng tạm thời với mốc cũ của hạng khác.
      // Nên chuyển qua 2 pha: đặt mốc tạm duy nhất cho cả 4 hạng, rồi đặt mốc thật.
      const TEMP_BASE = 900_000_000_000;
      for (let i = 0; i < rows.length; i++) {
        await tx.customerTier.update({ where: { id: rows[i].id }, data: { minSpend: TEMP_BASE + i } });
      }
      for (const t of input.tiers) {
        await tx.customerTier.update({ where: { tierCode: t.tier }, data: { minSpend: t.minSpend } });
      }

      await tx.systemSetting.upsert({
        where: { settingKey: KEY_EARN },
        update: { settingValue: String(input.amountPerPoint), updatedBy: ctx.userId },
        create: {
          settingKey: KEY_EARN,
          settingValue: String(input.amountPerPoint),
          description: "Số tiền (VNĐ) khách trả để được 1 điểm",
          updatedBy: ctx.userId,
        },
      });

      const after = await this.getConfig(tx);
      await writeAudit(tx, ctx, {
        action: "UPDATE_SETTING",
        module: "LOYALTY",
        entityType: "SETTING",
        details: { before, after },
      });
      return after;
    });
  }

  // ═════════════════ UC-CUS-08: tích điểm và tự động nâng hạng (SYSTEM, không có API cho client) ═════════════════
  //
  // Các hàm dưới đây do module POS / đổi trả gọi BÊN TRONG transaction của đơn hàng (truyền `tx`), để
  // điểm, chi tiêu lũy kế và hạng thẻ luôn khớp với đơn. Lỗi ở đâu thì hoàn tác cả đơn.

  /** Khóa dòng khách hàng để hai đơn đồng thời của cùng một khách không ghi đè số dư của nhau. */
  private async lockCustomer(tx: Tx, customerId: number) {
    await tx.$queryRaw`SELECT 1 FROM "CUSTOMERS" WHERE customer_id = ${customerId} FOR UPDATE`;
    const c = await tx.customer.findUnique({ where: { id: customerId }, include: { tier: true } });
    if (!c) throw new AppError(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng");
    return c;
  }

  /**
   * Đơn COMPLETED: cộng điểm trên số tiền khách THỰC TRẢ (totalAmount), cộng chi tiêu lũy kế, tự nâng hạng.
   * Khách bị khóa ưu đãi (INACTIVE) không tích điểm. Không bao giờ tự hạ hạng.
   */
  async earnPoints(tx: Tx, p: { customerId: number; orderId: number; amount: number }) {
    const cfg = await this.getConfig(tx);
    const c = await this.lockCustomer(tx, p.customerId);

    if (c.status !== "ACTIVE") {
      return { pointsEarned: 0, balanceAfter: c.rewardPoints, tier: c.tier.tierCode, upgradedTo: null as string | null };
    }

    const points = earnedPoints(p.amount, cfg.amountPerPoint);
    const newSpent = Number(c.totalSpent) + Math.max(0, p.amount);
    const balanceAfter = c.rewardPoints + points;

    // Nâng hạng nếu đạt mốc mới cao hơn hạng hiện tại
    const tiersAsc = cfg.tiers; // đã xếp theo minSpend tăng dần
    const target = tierForSpend(newSpent, tiersAsc);
    const current = tiersAsc.find((t) => t.tier === c.tier.tierCode);
    const upgrade = current !== undefined && target.minSpend > current.minSpend ? target : null;
    const newTierRow = upgrade ? await tx.customerTier.findUnique({ where: { tierCode: upgrade.tier } }) : null;

    await tx.customer.update({
      where: { id: c.id },
      data: { rewardPoints: balanceAfter, totalSpent: newSpent, ...(newTierRow ? { tierId: newTierRow.id } : {}) },
    });
    if (points > 0) {
      await tx.pointHistory.create({
        data: {
          customerId: c.id,
          orderId: p.orderId,
          actionType: "EARN",
          pointsChanged: points,
          balanceAfter,
        },
      });
    }
    if (upgrade) {
      // DATABASE.md: lịch sử nâng hạng lưu trong AUDIT_LOGS (user_id = NULL: hệ thống tự làm)
      await writeAudit(tx, null, {
        action: "TIER_UPGRADE",
        module: "LOYALTY",
        entityType: "CUSTOMER",
        entityId: c.id,
        details: { customerCode: c.customerCode, from: c.tier.tierCode, to: upgrade.tier, totalSpent: newSpent, orderId: p.orderId },
      });
    }

    return { pointsEarned: points, balanceAfter, tier: upgrade ? upgrade.tier : c.tier.tierCode, upgradedTo: upgrade ? upgrade.tier : null };
  }

  /**
   * Trả hàng có hoàn tiền: thu hồi điểm theo tiền hoàn (không vượt số dư) và trừ chi tiêu lũy kế.
   * Không hạ hạng thẻ (contract chỉ quy định tự nâng hạng).
   */
  async revokePoints(tx: Tx, p: { customerId: number; returnId: number; refundAmount: number }) {
    const cfg = await this.getConfig(tx);
    const c = await this.lockCustomer(tx, p.customerId);

    const points = revokedPoints(p.refundAmount, cfg.amountPerPoint, c.rewardPoints);
    const balanceAfter = c.rewardPoints - points;
    const newSpent = Math.max(0, Number(c.totalSpent) - Math.max(0, p.refundAmount));

    await tx.customer.update({ where: { id: c.id }, data: { rewardPoints: balanceAfter, totalSpent: newSpent } });
    if (points > 0) {
      await tx.pointHistory.create({
        data: { customerId: c.id, returnId: p.returnId, actionType: "REVOKE", pointsChanged: -points, balanceAfter },
      });
    }
    return { pointsRevoked: points, balanceAfter };
  }

  /** Quy tắc dùng điểm hiện hành, để POS tính trước (UC-POS-01a) mà không ghi gì. */
  async getRedeemRules(db: Tx = prisma) {
    return {
      redeemValue: await readNumberSetting(db, KEY_REDEEM_VALUE, DEFAULT_REDEEM_VALUE),
      maxPercent: await readNumberSetting(db, KEY_MAX_PERCENT, DEFAULT_MAX_REDEEM_PERCENT),
    };
  }

  /**
   * Dùng điểm cho một đơn: trừ điểm, ghi lịch sử, trả số tiền được giảm. `orderTotal` là giá trị đơn dùng để
   * tính trần X% (truyền vào thì mới kiểm trần).
   */
  async redeemPoints(tx: Tx, p: { customerId: number; orderId: number; points: number; orderTotal?: number }) {
    if (!Number.isInteger(p.points) || p.points <= 0) {
      throw new AppError(422, "CUS_POINTS_INVALID", "Số điểm sử dụng phải là số nguyên dương", "pointsUsed");
    }
    const rules = await this.getRedeemRules(tx);
    const c = await this.lockCustomer(tx, p.customerId);

    if (p.points > c.rewardPoints) {
      throw new AppError(422, "CUS_POINTS_INSUFFICIENT", "Số điểm khách muốn dùng vượt quá số dư hiện có", "pointsUsed");
    }
    if (p.orderTotal !== undefined) {
      const max = maxRedeemablePoints({
        balance: c.rewardPoints,
        orderTotal: p.orderTotal,
        redeemValue: rules.redeemValue,
        maxPercent: rules.maxPercent,
      });
      if (p.points > max) {
        throw new AppError(422, "CUS_POINTS_EXCEED_LIMIT", `Chỉ được dùng điểm tối đa ${rules.maxPercent}% giá trị đơn (tối đa ${max} điểm)`, "pointsUsed");
      }
    }

    const balanceAfter = c.rewardPoints - p.points;
    await tx.customer.update({ where: { id: c.id }, data: { rewardPoints: balanceAfter } });
    await tx.pointHistory.create({
      data: { customerId: c.id, orderId: p.orderId, actionType: "REDEEM", pointsChanged: -p.points, balanceAfter },
    });
    return { pointsUsed: p.points, pointsDiscountAmount: pointsToMoney(p.points, rules.redeemValue), balanceAfter };
  }
}
