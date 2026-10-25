import { z } from "zod";

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive("ID không hợp lệ"),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .transform((v) => (v === "" ? null : v))
    .nullish();

// Các trường KHÔNG có default. Schema tạo thêm default, schema sửa dùng .partial() trên bản này,
// nhờ vậy PATCH không bao giờ ghi đè dữ liệu bằng giá trị mặc định.
const fields = {
  sku: z
    .string()
    .trim()
    .min(1, "SKU là bắt buộc")
    .max(50, "SKU tối đa 50 ký tự")
    .transform((s) => s.toUpperCase()),
  barcode: optionalText(50),
  productName: z.string().trim().min(1, "Tên sản phẩm là bắt buộc").max(255, "Tên sản phẩm tối đa 255 ký tự"),
  categoryId: z.number("Danh mục là bắt buộc").int().positive("Danh mục không hợp lệ"),
  brandId: z.number("Thương hiệu là bắt buộc").int().positive("Thương hiệu không hợp lệ"),
  unit: z.string().trim().min(1, "Đơn vị tính là bắt buộc").max(20, "Đơn vị tối đa 20 ký tự"),
  volume: optionalText(30),
  skinType: optionalText(50),
  retailPrice: z.number("Giá bán là bắt buộc").min(0, "Giá bán phải ≥ 0").max(9_999_999_999, "Giá bán quá lớn"),
  taxRate: z.number().min(0, "Thuế suất phải ≥ 0").max(1, "Thuế suất là tỉ lệ 0–1, ví dụ 0.1 = 10%"),
  minStockAlert: z.number().int("Phải là số nguyên").min(0, "Phải ≥ 0"),
  description: optionalText(5000),
  imageUrl: optionalText(255),
  isSellable: z.boolean(),
};

export const createProductSchema = z.object({
  ...fields,
  unit: fields.unit.default("Chai"),
  taxRate: fields.taxRate.default(0.1),
  minStockAlert: fields.minStockAlert.default(5),
  isSellable: fields.isSellable.default(true),
});

export const updateProductSchema = z
  .object(fields)
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const listProductsQuerySchema = z.object({
  keyword: z.string().trim().optional(), // SKU / tên / mã vạch
  categoryId: z.coerce.number().int().positive().optional(),
  brandId: z.coerce.number().int().positive().optional(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
