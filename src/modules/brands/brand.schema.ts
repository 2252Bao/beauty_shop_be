import { z } from "zod";

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive("ID không hợp lệ"),
});

export const createBrandSchema = z.object({
  brandCode: z
    .string()
    .trim()
    .min(1, "Mã thương hiệu là bắt buộc")
    .max(50, "Mã thương hiệu tối đa 50 ký tự")
    .regex(/^[A-Za-z0-9_-]+$/, "Mã chỉ gồm chữ, số, dấu _ và -")
    .transform((s) => s.toUpperCase()),
  brandName: z.string().trim().min(1, "Tên thương hiệu là bắt buộc").max(100, "Tên thương hiệu tối đa 100 ký tự"),
  description: z.string().trim().max(255, "Mô tả tối đa 255 ký tự").optional().nullable(),
});

export const updateBrandSchema = createBrandSchema
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const listBrandsQuerySchema = z.object({
  keyword: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export type UpdateBrandInput = z.infer<typeof updateBrandSchema>;
export type ListBrandsQuery = z.infer<typeof listBrandsQuerySchema>;
