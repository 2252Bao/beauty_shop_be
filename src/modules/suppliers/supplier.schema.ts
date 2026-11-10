import { z } from "zod";
import { optionalText, pageFields } from "../../utils/zod";

// Định danh trên URL là supplierCode
export const supplierCodeParamSchema = z.object({
  supplierCode: z.string().trim().min(1, "Mã nhà cung cấp là bắt buộc").max(50).toUpperCase(),
});

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(100, "Email tối đa 100 ký tự")
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email không đúng định dạng")
  .transform((v) => (v === "" ? null : v))
  .nullish();

// Contract UC-SUPP-02: bắt buộc supplierName, phone, address
const fields = {
  supplierName: z.string().trim().min(1, "Tên nhà cung cấp là bắt buộc").max(255, "Tên tối đa 255 ký tự"),
  taxCode: optionalText(50),
  phone: z.string().trim().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10-11 số)"),
  email,
  address: z.string().trim().min(1, "Địa chỉ là bắt buộc").max(255, "Địa chỉ tối đa 255 ký tự"),
  contactPerson: optionalText(100),
  discountNote: optionalText(2000),
};

export const createSupplierSchema = z.object(fields);

// supplierCode là định danh nên KHÔNG đổi được. PUT nhận đủ hoặc một phần trường.
export const updateSupplierSchema = z
  .object(fields)
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const listSuppliersQuerySchema = z.object({
  keyword: z.string().trim().optional(), // tên NCC, SĐT, mã số thuế (UC-SUPP-05)
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  ...pageFields,
});

export const supplierProductsQuerySchema = z.object({
  keyword: z.string().trim().optional(), // tên sản phẩm (UC-SUPP-08)
  ...pageFields,
});

export const supplierOrdersQuerySchema = z.object({
  status: z.enum(["DRAFT", "COMPLETED", "CANCELLED"]).optional(),
  ...pageFields,
});

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
export type SupplierProductsQuery = z.infer<typeof supplierProductsQuerySchema>;
export type SupplierOrdersQuery = z.infer<typeof supplierOrdersQuerySchema>;
