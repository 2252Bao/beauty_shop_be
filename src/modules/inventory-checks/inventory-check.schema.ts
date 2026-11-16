import { z } from "zod";
import { pageFields } from "../../utils/zod";

export const checkCodeParamSchema = z.object({
  checkCode: z.string().trim().min(1, "Mã phiếu kiểm là bắt buộc").max(50).toUpperCase(),
});

export const createInventoryCheckSchema = z.object({
  scope: z.string().trim().min(1, "Phạm vi kiểm kho là bắt buộc").max(100),
});

export const listInventoryChecksQuerySchema = z.object({
  status: z.enum(["IN_PROGRESS", "APPROVED", "REJECTED"]).optional(),
  ...pageFields,
});

export type CreateInventoryCheckInput = z.infer<typeof createInventoryCheckSchema>;
export type ListInventoryChecksQuery = z.infer<typeof listInventoryChecksQuerySchema>;
