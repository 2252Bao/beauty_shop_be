import { z } from "zod";

// Định danh trên URL là sku
export const skuParamSchema = z.object({
  sku: z.string().trim().min(1, "SKU là bắt buộc").max(50, "SKU tối đa 50 ký tự").toUpperCase(),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .transform((v) => (v === "" ? null : v))
    .nullish();

// Các trường KHÔNG có default. Schema tạo thêm default, schema sửa dùng .partial() trên bản này,
// nhờ vậy sửa sản phẩm không bao giờ ghi đè dữ liệu bằng giá trị mặc định.
const fields = {
  productName: z.string().trim().min(1, "Tên sản phẩm là bắt buộc").max(255, "Tên sản phẩm tối đa 255 ký tự"),
  categoryCode: z.string().trim().min(1, "Mã danh mục là bắt buộc").max(50, "Mã danh mục tối đa 50 ký tự").toUpperCase(),
  brandCode: z.string().trim().min(1, "Mã thương hiệu là bắt buộc").max(50, "Mã thương hiệu tối đa 50 ký tự").toUpperCase(),
  unit: z.string().trim().min(1, "Đơn vị tính là bắt buộc").max(20, "Đơn vị tối đa 20 ký tự"),
  barcode: optionalText(50),
  volume: optionalText(30),
  skinType: optionalText(50),
  retailPrice: z.number("Giá bán là bắt buộc").min(0, "Giá bán phải ≥ 0").max(9_999_999_999, "Giá bán quá lớn"),
  taxRate: z.number("Thuế suất là bắt buộc").min(0, "Thuế suất phải ≥ 0").max(1, "Thuế suất là tỉ lệ 0–1, ví dụ 0.1 = 10%"),
  minStockAlert: z.number("Ngưỡng cảnh báo phải là số").int("Phải là số nguyên").min(0, "Phải ≥ 0"),
  description: optionalText(5000),
  imageUrl: optionalText(255),
  isSellable: z.boolean("isSellable phải là true hoặc false"),
};

// Contract UC-PROD-01: bắt buộc sku, productName, categoryCode, brandCode, unit, retailPrice, taxRate.
export const createProductSchema = z.object({
  sku: z.string().trim().min(1, "SKU là bắt buộc").max(50, "SKU tối đa 50 ký tự").toUpperCase(),
  ...fields,
  minStockAlert: fields.minStockAlert.default(5),
  isSellable: fields.isSellable.default(true),
});

// sku là định danh nên KHÔNG đổi được; nếu body gửi kèm thì bị bỏ qua.
export const updateProductSchema = z
  .object(fields)
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const listProductsQuerySchema = z.object({
  keyword: z.string().trim().optional(), // SKU, tên, mã vạch
  categoryCode: z.string().trim().toUpperCase().optional(),
  brandCode: z.string().trim().toUpperCase().optional(),
  status: z.enum(["ACTIVE", "DISCONTINUED"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
