import { z } from "zod";
import { idParamSchema, optionalText, pageFields } from "../../utils/zod";

export { idParamSchema };

const email = z
  .string()
  .trim()
  .max(100, "Email tối đa 100 ký tự")
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email không đúng định dạng")
  .transform((v) => (v === "" ? null : v))
  .nullish();

export const createSupplierSchema = z.object({
  supplierName: z.string().trim().min(1, "Tên nhà cung cấp là bắt buộc").max(255, "Tên tối đa 255 ký tự"),
  taxCode: optionalText(50),
  phoneNumber: z.string().trim().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10-11 số)"),
  email,
  address: z.string().trim().min(1, "Địa chỉ là bắt buộc").max(255, "Địa chỉ tối đa 255 ký tự"),
  contactPerson: optionalText(100),
  note: optionalText(2000),
});

export const updateSupplierSchema = createSupplierSchema
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: "Cần ít nhất một trường để cập nhật" });

export const listSuppliersQuerySchema = z.object({
  keyword: z.string().trim().optional(), // mã, tên, SĐT, mã số thuế
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  ...pageFields,
});

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
