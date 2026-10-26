import { z } from "zod";
import { dateString, pageFields } from "../../utils/zod";

export const productIdParamSchema = z.object({
  productId: z.coerce.number().int().positive("ID sản phẩm không hợp lệ"),
});

export const batchIdParamSchema = z.object({
  batchId: z.coerce.number().int().positive("ID lô không hợp lệ"),
});

// UC05: tìm theo SKU, tên, mã vạch hoặc mã lô
export const listStockQuerySchema = z.object({
  keyword: z.string().trim().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  brandId: z.coerce.number().int().positive().optional(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).optional(),
  hasStock: z.enum(["true", "false"]).optional(),
  ...pageFields,
});

export const batchesQuerySchema = z.object({
  includeEmpty: z.enum(["true", "false"]).optional(), // mặc định chỉ lô còn tồn
});

export const movementsQuerySchema = z.object({
  referenceType: z.enum(["PURCHASE", "SALE", "RETURN", "CHECK_ADJUST", "DISPOSAL"]).optional(),
  from: dateString("Từ ngày").optional(),
  to: dateString("Đến ngày").optional(),
  ...pageFields,
});

// UC06
export const expiryQuerySchema = z.object({
  status: z.enum(["ALL", "NEAR_EXPIRY", "EXPIRED"]).default("ALL"),
  productId: z.coerce.number().int().positive().optional(),
  keyword: z.string().trim().optional(),
  expFrom: dateString("Hạn dùng từ").optional(),
  expTo: dateString("Hạn dùng đến").optional(),
  ...pageFields,
});

export type ListStockQuery = z.infer<typeof listStockQuerySchema>;
export type BatchesQuery = z.infer<typeof batchesQuerySchema>;
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;
export type ExpiryQuery = z.infer<typeof expiryQuerySchema>;
