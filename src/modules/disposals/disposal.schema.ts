import { z } from "zod";

export const disposalCodeParamSchema = z.object({
  disposalCode: z.string().trim().min(1, "Mã phiếu xuất hủy là bắt buộc").max(50).toUpperCase(),
});

const disposalItemSchema = z.object({
  batchId: z.number().int().positive("batchId phải là số nguyên dương"),
  quantity: z
    .number()
    .int("Số lượng phải là số nguyên")
    .positive("Số lượng phải lớn hơn 0")
    .max(1_000_000, "Số lượng quá lớn"),
  itemReason: z.string().trim().max(255).nullish(),
});

export const createDisposalSchema = z.object({
  reason: z.string().trim().min(1, "Lý do xuất hủy là bắt buộc").max(2000),
  items: z
    .array(disposalItemSchema)
    .min(1, "Phiếu xuất hủy cần ít nhất một dòng hàng")
    .max(200, "Tối đa 200 dòng hàng mỗi phiếu"),
});

export type CreateDisposalInput = z.infer<typeof createDisposalSchema>;
