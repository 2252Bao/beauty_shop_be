import { z } from "zod";
import { pageFields } from "../../utils/zod";

export const checkCodeParamSchema = z.object({
  checkCode: z.string().trim().min(1, "Mã phiếu kiểm là bắt buộc").max(50).toUpperCase(),
});

export const createInventoryCheckSchema = z.object({
  scope: z.string().trim().min(1, "Phạm vi kiểm kho là bắt buộc").max(100),
  checkType: z.enum(["WAREHOUSE", "DISPLAY"]).default("WAREHOUSE"),
  scheduledAt: z.string().datetime().optional().nullable(),
  assignedToId: z.number().int().positive().optional().nullable(),
});

export const submitInventoryCheckSchema = z.object({
  items: z.array(z.object({
    batchId: z.number().int().positive().optional(),
    productId: z.number().int().positive().optional(),
    sku: z.string().trim().min(1).max(50).optional(),
    countedQty: z.number().int().nonnegative().max(2147483647),
    note: z.string().trim().max(255).optional(),
  })).min(1).max(1000),
}).refine((value) => value.items.every((item) => item.batchId !== undefined || item.productId !== undefined), {
  message: "Mỗi dòng kiểm kê phải có batchId hoặc productId",
});

export const listInventoryChecksQuerySchema = z.object({
  status: z.enum(["IN_PROGRESS", "APPROVED", "REJECTED"]).optional(),
  ...pageFields,
});

export const displayStockParamSchema = z.object({
  batchId: z.coerce.number().int().positive(),
});

export const updateDisplayStockSchema = z.object({
  quantity: z.number().int().nonnegative().max(2147483647),
});

export type CreateInventoryCheckInput = z.infer<typeof createInventoryCheckSchema>;
export type ListInventoryChecksQuery = z.infer<typeof listInventoryChecksQuerySchema>;
