import { z } from "zod";

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải đúng định dạng YYYY-MM-DD")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Ngày không hợp lệ");
const stepSchema = z.object({
  minOrderValue: z.number().finite().nonnegative(),
  discountType: z.enum(["PERCENT", "FIXED_AMOUNT"]),
  discountValue: z.number().finite().positive(),
  maxDiscountAmount: z.number().finite().nonnegative().optional(),
}).strict();

const createPromotionFields = {
  promotionName: z.string().trim().min(1),
  promotionType: z.enum(["PERCENT_ORDER", "FIXED_ORDER", "BUY_X_GET_Y", "COMBO", "STEP_DISCOUNT"]),
  voucherCode: z.string().trim().min(1),
  applyScope: z.string().trim().min(1),
  discountType: z.enum(["PERCENT", "FIXED_AMOUNT"]),
  discountValue: z.number().finite().positive(),
  maxDiscountAmount: z.number().finite().nonnegative().optional(),
  minOrderValue: z.number().finite().nonnegative().default(0),
  startDate: dateSchema,
  endDate: dateSchema,
  usageLimit: z.number().int().positive().optional(),
  limitPerCustomer: z.number().int().positive().optional(),
  steps: z.array(stepSchema).default([]),
};

export const createPromotionSchema = z.object(createPromotionFields).strict().superRefine((data, ctx) => {
  if (data.startDate > data.endDate) {
    ctx.addIssue({ code: "custom", message: "Ngày bắt đầu không được lớn hơn ngày kết thúc", path: ["endDate"] });
  }
  if (data.limitPerCustomer !== undefined && data.usageLimit !== undefined
    && data.limitPerCustomer > data.usageLimit) {
    ctx.addIssue({
      code: "custom",
      message: "Số lượt sử dụng trên mỗi khách hàng không được vượt quá tổng số lượt sử dụng",
      path: ["limitPerCustomer"],
    });
  }
  if (data.discountType === "PERCENT" && data.discountValue > 100) {
    ctx.addIssue({ code: "custom", message: "Mức giảm không hợp lệ", path: ["discountValue"] });
  }
  data.steps.forEach((step, index) => {
    if (step.discountType === "PERCENT" && step.discountValue > 100) {
      ctx.addIssue({
        code: "custom",
        message: "Mức giảm không hợp lệ",
        path: ["steps", index, "discountValue"],
      });
    }
    if (data.steps.findIndex((other) => other.minOrderValue === step.minOrderValue) !== index) {
      ctx.addIssue({
        code: "custom",
        message: "Mốc giá trị đơn hàng trong steps không được trùng nhau",
        path: ["steps", index, "minOrderValue"],
      });
    }
  });
  if (data.promotionType === "PERCENT_ORDER" && data.discountType !== "PERCENT") {
    ctx.addIssue({ code: "custom", message: "PERCENT_ORDER phải sử dụng discountType PERCENT", path: ["discountType"] });
  }
  if (data.promotionType === "FIXED_ORDER" && data.discountType !== "FIXED_AMOUNT") {
    ctx.addIssue({
      code: "custom",
      message: "FIXED_ORDER phải sử dụng discountType FIXED_AMOUNT",
      path: ["discountType"],
    });
  }
  if (data.promotionType === "STEP_DISCOUNT" && data.steps.length === 0) {
    ctx.addIssue({ code: "custom", message: "STEP_DISCOUNT phải có ít nhất một step", path: ["steps"] });
  }
});

export const updatePromotionSchema = z.object({
  promotionName: createPromotionFields.promotionName.optional(),
  discountType: createPromotionFields.discountType.optional(),
  discountValue: createPromotionFields.discountValue.optional(),
  minOrderValue: createPromotionFields.minOrderValue.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  usageLimit: createPromotionFields.usageLimit.optional(),
  limitPerCustomer: createPromotionFields.limitPerCustomer.optional(),
}).strict().refine((data) => Object.keys(data).length > 0, "Cần cung cấp ít nhất một trường để cập nhật");

export const listPromotionsQuerySchema = z.object({
  keyword: z.string().optional(),
  status: z.enum(["PENDING", "ACTIVE", "PAUSED", "EXPIRED"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export type CreatePromotionInput = z.infer<typeof createPromotionSchema>;
export type UpdatePromotionInput = z.infer<typeof updatePromotionSchema>;
export type ListPromotionsQuery = z.infer<typeof listPromotionsQuerySchema>;
