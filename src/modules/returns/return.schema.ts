import { z } from "zod";

const orderCode = z.string().trim().min(1).max(50);
const returnCode = z.string().trim().min(1).max(50);
const amount = z.number().finite().nonnegative().max(9999999999.99);

const returnItemSchema = z.object({
  orderDetailId: z.number().int().positive(),
  quantity: z.number().int().positive().max(2147483647),
  itemCondition: z.enum(["INTACT", "DAMAGED_OR_OPENED"]),
});

const returnedGiftSchema = z.object({
  sku: z.string().trim().min(1).max(50),
  quantity: z.number().int().positive().max(2147483647),
  condition: z.enum(["INTACT", "DAMAGED", "NOT_RETURNED"]),
});

export const createReturnSchema = z.object({
  originalOrderCode: orderCode,
  shiftId: z.number().int().positive(),
  returnReason: z.enum(["DEFECTIVE_PRODUCT", "SKIN_ALLERGY", "CHANGE_OF_MIND"]),
  items: z.array(returnItemSchema).min(1).max(100),
  returnedGifts: z.array(returnedGiftSchema).max(100).optional().default([]),
});

export const createExchangeSchema = z.object({
  originalOrderCode: orderCode,
  shiftId: z.number().int().positive(),
  returnItems: z.array(returnItemSchema.extend({
    returnReason: z.enum(["DEFECTIVE_PRODUCT", "SKIN_ALLERGY", "CHANGE_OF_MIND", "MANUFACTURER_DEFECT"]),
  })).min(1).max(100),
  exchangeItems: z.array(z.object({
    sku: z.string().trim().min(1).max(50),
    quantity: z.number().int().positive().max(2147483647),
  })).min(1).max(100),
  returnedGifts: z.array(returnedGiftSchema).max(100).optional().default([]),
});

export const returnCodeParamSchema = z.object({ returnCode });
export const orderCodeParamSchema = z.object({ orderCode });

export const refundSchema = z.object({
  refundMethod: z.enum(["CASH", "BANK_TRANSFER"]),
  managerOtp: z.string().regex(/^\d{6}$/).optional(),
});

export const approvalSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(1000).optional(),
});

export const refundListQuerySchema = z.object({
  keyword: z.string().trim().max(100).optional(),
  status: z.enum(["WAITING_APPROVAL", "WAITING_FOR_REFUND", "COMPLETED", "REJECTED"]).optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
}).refine(
  (query) => !query.fromDate || !query.toDate || query.fromDate <= query.toDate,
  { message: "fromDate không được lớn hơn toDate", path: ["fromDate"] },
);

const policyRuleSchema = z.object({
  caseCode: z.enum(["MANUFACTURER_DEFECT", "SKIN_ALLERGY", "CHANGE_OF_MIND", "NEAR_EXPIRY_SALE"]),
  caseName: z.string().trim().min(1).max(100).optional(),
  returnWindowDays: z.number().int().nonnegative().nullable().optional(),
  useTierWindow: z.boolean().optional(),
  requireSealed: z.boolean().optional(),
  approverRole: z.string().trim().min(1).max(50).nullable().optional(),
  refundMethod: z.enum(["EXCHANGE_ONLY", "EXCHANGE_OR_REFUND", "NONE"]),
}).superRefine((rule, context) => {
  if (rule.useTierWindow && rule.returnWindowDays !== undefined && rule.returnWindowDays !== null) {
    context.addIssue({
      code: "custom",
      path: ["returnWindowDays"],
      message: "returnWindowDays phải null khi dùng thời hạn theo hạng",
    });
  }
});

export const updateReturnPolicySchema = z.object({
  policies: z.array(policyRuleSchema).min(1).max(4),
  refundOtpThreshold: amount,
}).superRefine((input, context) => {
  const caseCodes = input.policies.map(({ caseCode }) => caseCode);
  if (new Set(caseCodes).size !== caseCodes.length) {
    context.addIssue({ code: "custom", path: ["policies"], message: "caseCode không được trùng" });
  }
});

export type CreateReturnInput = z.infer<typeof createReturnSchema>;
export type CreateExchangeInput = z.infer<typeof createExchangeSchema>;
export type RefundInput = z.infer<typeof refundSchema>;
export type RefundListQuery = z.infer<typeof refundListQuerySchema>;
export type ReturnPolicyRuleInput = z.infer<typeof policyRuleSchema>;
export type UpdateReturnPolicyInput = z.infer<typeof updateReturnPolicySchema>;
