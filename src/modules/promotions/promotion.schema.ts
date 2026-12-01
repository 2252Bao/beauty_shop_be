import { z } from "zod";
import { pageFields } from "../../utils/zod";

export const voucherCodeParamSchema = z.object({
  voucherCode: z.string().trim().min(1).max(50).toUpperCase(),
});

export const listPromotionsQuerySchema = z.object({
  keyword: z.string().trim().optional(),
  status: z.enum(["DRAFT", "PENDING", "ACTIVE", "PAUSED", "EXPIRED", "CANCELLED"]).optional(),
  promotionType: z.enum([
    "PERCENT_ORDER",
    "FIXED_ORDER",
    "BUY_X_GET_Y",
    "COMBO",
    "STEP_DISCOUNT",
    "TIER_1_ITEM_DISCOUNT",
    "TIER_2_BUY_X_GET_Y",
    "TIER_3_ORDER_TIER",
    "TIER_4_THRESHOLD_GIFT",
  ]).optional(),
  minTierCode: z.string().trim().toUpperCase().optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
  ...pageFields,
}).refine(
  (query) => !query.fromDate || !query.toDate || query.fromDate <= query.toDate,
  { message: "fromDate không được lớn hơn toDate", path: ["fromDate"] },
);

export const promotionBodySchema = z.object({
  promotionName: z.string().trim().min(1).max(255),
  description: z.string().trim().max(4000).optional().nullable(),
  promotionType: z.enum([
    "PERCENT_ORDER",
    "FIXED_ORDER",
    "BUY_X_GET_Y",
    "COMBO",
    "STEP_DISCOUNT",
    "TIER_1_ITEM_DISCOUNT",
    "TIER_2_BUY_X_GET_Y",
    "TIER_3_ORDER_TIER",
    "TIER_4_THRESHOLD_GIFT",
  ]),
  voucherCode: z.string().trim().min(1).max(50).optional().nullable(),
  customerCode: z.string().trim().min(1).max(50).optional().nullable(),
  applyScope: z.enum(["ALL", "CATEGORY", "BRAND", "PRODUCT", "CUSTOMER"]).optional().nullable(),
  discountType: z.enum(["PERCENT", "FIXED_AMOUNT"]).optional().nullable(),
  discountValue: z.number().finite().positive().optional().nullable(),
  maxDiscountAmount: z.number().finite().nonnegative().optional().nullable(),
  minOrderValue: z.number().finite().nonnegative().default(0),
  minTierCode: z.string().trim().toUpperCase().optional().nullable(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  usageLimit: z.number().int().positive().optional().nullable(),
  limitPerCustomer: z.number().int().positive().optional().nullable(),
  maxQuantity: z.number().int().positive().optional().nullable(),
  promotionTier: z.number().int().min(1).max(4).optional().nullable(),
  thresholdAmount: z.number().finite().nonnegative().optional().nullable(),
  buySku: z.string().trim().min(1).max(50).optional().nullable(),
  giftSku: z.string().trim().min(1).max(50).optional().nullable(),
  buyQuantity: z.number().int().positive().optional().nullable(),
  items: z.array(z.object({
    sku: z.string().trim().min(1).max(50),
    role: z.enum(["BUY", "GIFT", "TARGET"]).default("TARGET"),
    quantity: z.number().int().positive().default(1),
  })).optional().default([]),
  steps: z.array(z.object({
    minOrderValue: z.number().finite().nonnegative(),
    discountType: z.enum(["PERCENT", "FIXED_AMOUNT"]),
    discountValue: z.number().finite().positive(),
    maxDiscountAmount: z.number().finite().nonnegative().optional().nullable(),
  })).max(20).optional().default([]),
}).superRefine((input, ctx) => {
  if (new Date(input.startAt) >= new Date(input.endAt)) {
    ctx.addIssue({ code: "custom", path: ["endAt"], message: "Ngày kết thúc phải sau ngày bắt đầu" });
  }
  if (input.usageLimit !== null && input.usageLimit !== undefined
    && input.limitPerCustomer !== null && input.limitPerCustomer !== undefined
    && input.limitPerCustomer > input.usageLimit) {
    ctx.addIssue({
      code: "custom",
      path: ["limitPerCustomer"],
      message: "Giới hạn mỗi khách không được vượt tổng lượt sử dụng",
    });
  }
  if (input.discountType === "PERCENT"
    && input.discountValue !== null
    && input.discountValue !== undefined
    && input.discountValue > 100) {
    ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Giảm theo phần trăm không được vượt 100%" });
  }
  if (input.promotionType === "TIER_2_BUY_X_GET_Y") {
    if (!input.buySku || !input.giftSku || !input.buyQuantity) {
      ctx.addIssue({ code: "custom", path: ["promotionTier"], message: "Tầng 2 cần buySku, giftSku và buyQuantity" });
    }
  }
  if (input.promotionType === "TIER_4_THRESHOLD_GIFT") {
    if (!input.thresholdAmount || !input.giftSku) {
      ctx.addIssue({ code: "custom", path: ["promotionTier"], message: "Tầng 4 cần thresholdAmount và giftSku" });
    }
  }
  if (input.promotionType === "TIER_1_ITEM_DISCOUNT" && input.items.length === 0) {
    ctx.addIssue({ code: "custom", path: ["items"], message: "Tầng 1 cần ít nhất một SKU giảm giá" });
  }
  if (input.promotionType === "TIER_3_ORDER_TIER" && input.steps.length === 0) {
    ctx.addIssue({ code: "custom", path: ["steps"], message: "Tầng 3 cần ít nhất một bậc giảm theo tổng đơn" });
  }
});

export type PromotionInput = z.infer<typeof promotionBodySchema>;
