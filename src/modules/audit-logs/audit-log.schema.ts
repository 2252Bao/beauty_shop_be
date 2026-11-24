import { z } from "zod";
import { dateString, pageFields } from "../../utils/zod";

export const logIdParamSchema = z.object({
  logId: z.coerce.number().int().positive("ID nhật ký không hợp lệ"),
});

export const listAuditLogsQuerySchema = z.object({
  from: dateString("Từ ngày").optional(),
  to: dateString("Đến ngày").optional(),
  action: z.string().trim().max(100).optional(), // LOGIN, CREATE_PRODUCT, TIER_UPGRADE...
  module: z.string().trim().max(50).optional(), // AUTH, PRODUCT, INVENTORY, LOYALTY...
  entityType: z.string().trim().max(50).optional(), // PRODUCT, SUPPLIER, CUSTOMER...
  entityId: z.coerce.number().int().positive().optional(),
  keyword: z.string().trim().optional(), // username hoặc họ tên người thực hiện
  ...pageFields,
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
