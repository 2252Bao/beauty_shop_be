import { z } from "zod";

// Contract UC-REP-03: nearExpiryDays chỉ nhận 30 hoặc 60. Không gửi thì dùng ngưỡng hệ thống (EXPIRY_WARNING_DAYS).
export const inventoryReportQuerySchema = z.object({
  nearExpiryDays: z.enum(["30", "60"], "nearExpiryDays chỉ nhận 30 hoặc 60").transform(Number).optional(),
});

export type InventoryReportQuery = z.infer<typeof inventoryReportQuerySchema>;
