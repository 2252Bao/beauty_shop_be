import { z } from "zod";
import { dateString, pageFields } from "../../utils/zod";

export const skuParamSchema = z.object({
  sku: z.string().trim().min(1, "SKU là bắt buộc").max(50).toUpperCase(),
});

export const batchIdParamSchema = z.object({
  batchId: z.coerce.number().int().positive("ID lô không hợp lệ"),
});

// UC-STK-02: tìm theo SKU, tên, mã vạch hoặc mã lô
export const listStockQuerySchema = z.object({
  keyword: z.string().trim().optional(),
  hasStock: z.enum(["true", "false"]).optional(),
  lowStock: z.enum(["true", "false"]).optional(),
  nearExpiry: z.enum(["true", "false"]).optional(),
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

// UC-STK-03: không gửi status = cả cận hạn lẫn hết hạn
export const expiryAlertsQuerySchema = z.object({
  status: z.enum(["NEAR_EXPIRY", "EXPIRED"]).optional(),
  sku: z.string().trim().toUpperCase().optional(),
  expFrom: dateString("Hạn dùng từ").optional(),
  expTo: dateString("Hạn dùng đến").optional(),
  ...pageFields,
});

export type ListStockQuery = z.infer<typeof listStockQuerySchema>;
export type BatchesQuery = z.infer<typeof batchesQuerySchema>;
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;
export type ExpiryAlertsQuery = z.infer<typeof expiryAlertsQuerySchema>;

export const transferDirectionSchema = z.enum(["WAREHOUSE_TO_DISPLAY", "DISPLAY_TO_WAREHOUSE"]);

export const transferItemSchema = z.object({
  productId: z.number().int().positive(),
  batchId: z.number().int().positive().optional(),
  quantity: z.number().int().positive().max(2147483647),
});

export const createTransferSchema = z.object({
  direction: transferDirectionSchema,
  note: z.string().trim().max(255).optional(),
  items: z.array(transferItemSchema).min(1).max(100),
});

export const suggestTransferQuerySchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive(),
  direction: transferDirectionSchema,
});

export const listTransfersQuerySchema = z.object({
  direction: transferDirectionSchema.optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
  ...pageFields,
}).refine(
  (query) => !query.fromDate || !query.toDate || query.fromDate <= query.toDate,
  { message: "fromDate không được lớn hơn toDate", path: ["fromDate"] },
);

export const transferCodeParamSchema = z.object({
  transferCode: z.string().trim().min(1).max(50).toUpperCase(),
});
