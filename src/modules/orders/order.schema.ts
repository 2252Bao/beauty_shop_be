import { z } from "zod";

const orderItemsSchema = z.array(z.object({
  sku: z.string().trim().min(1),
  quantity: z.number().int().positive().max(2147483647),
  sourceLocation: z.enum(["DISPLAY", "WAREHOUSE"]).default("DISPLAY"),
})).min(1).max(100);

export const calculateOrderSchema = z.object({
  customerCode: z.string().trim().min(1).optional().nullable(),
  voucherCode: z.string().trim().min(1).optional().nullable(),
  pointsUsed: z.number().int().nonnegative().max(2147483647).default(0),
  items: orderItemsSchema,
});

export const createOrderSchema = calculateOrderSchema.extend({
  shiftId: z.number().int().positive(),
  saveAsDraft: z.boolean().default(false),
});

export const listDraftsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const applyVoucherSchema = z.object({
  voucherCode: z.string().trim().min(1),
});

export const paymentSchema = z.object({
  paymentMethod: z.enum(["CASH", "BANK_TRANSFER", "CARD"]),
  amountReceived: z.number().finite().nonnegative().max(9999999999.99).optional(),
});

export const orderCodeParamSchema = z.object({
  orderCode: z.string().trim().min(1),
});

export type CalculateOrderInput = z.infer<typeof calculateOrderSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
