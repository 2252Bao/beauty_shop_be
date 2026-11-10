import { z } from "zod";

// Định danh trên URL là categoryCode (cùng quy ước với customerCode, supplierCode...)
export const categoryCodeParamSchema = z.object({
  categoryCode: z.string().trim().min(1, "Mã danh mục là bắt buộc").max(50, "Mã danh mục tối đa 50 ký tự").toUpperCase(),
});

const categoryName = z.string().trim().min(1, "Tên danh mục là bắt buộc").max(100, "Tên danh mục tối đa 100 ký tự");
const description = z.string().trim().max(255, "Mô tả tối đa 255 ký tự").optional().nullable();

export const createCategorySchema = z.object({
  categoryCode: z
    .string()
    .trim()
    .min(1, "Mã danh mục là bắt buộc")
    .max(50, "Mã danh mục tối đa 50 ký tự")
    .regex(/^[A-Za-z0-9_-]+$/, "Mã chỉ gồm chữ, số, dấu _ và -")
    .toUpperCase(),
  categoryName,
  description,
});

// categoryCode là định danh nên KHÔNG đổi được; nếu body gửi kèm thì bị bỏ qua.
export const updateCategorySchema = z
  .object({ categoryName, description })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const listCategoriesQuerySchema = z.object({
  keyword: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
