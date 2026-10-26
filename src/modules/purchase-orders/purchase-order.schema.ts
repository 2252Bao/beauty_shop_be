import { z } from "zod";
import { dateString, idParamSchema, optionalText, pageFields } from "../../utils/zod";

export { idParamSchema };

const itemSchema = z.object({
  productId: z.number("Sản phẩm là bắt buộc").int().positive("Sản phẩm không hợp lệ"),
  lotCode: z.string().trim().min(1, "Mã lô là bắt buộc").max(50, "Mã lô tối đa 50 ký tự").toUpperCase(),
  mfgDate: dateString("Ngày sản xuất").nullish(),
  expDate: dateString("Hạn dùng"),
  quantity: z
    .number("Số lượng là bắt buộc")
    .int("Số lượng phải là số nguyên")
    .positive("Số lượng phải lớn hơn 0")
    .max(1_000_000, "Số lượng quá lớn"),
  unitCost: z.number("Giá nhập là bắt buộc").min(0, "Giá nhập phải ≥ 0").max(9_999_999_999, "Giá nhập quá lớn"),
});

// Dùng cho cả tạo mới (POST) và thay toàn bộ nội dung phiếu nháp (PUT).
export const purchaseOrderBodySchema = z.object({
  supplierId: z.number("Nhà cung cấp là bắt buộc").int().positive("Nhà cung cấp không hợp lệ"),
  supplierInvoiceNo: optionalText(50),
  note: optionalText(2000),
  items: z
    .array(itemSchema)
    .min(1, "Phiếu nhập cần ít nhất một dòng hàng")
    .max(200, "Tối đa 200 dòng hàng mỗi phiếu"),
});

export const listPurchaseOrdersQuerySchema = z.object({
  keyword: z.string().trim().optional(), // mã phiếu, số hóa đơn NCC, tên NCC
  status: z.enum(["DRAFT", "COMPLETED", "CANCELLED"]).optional(),
  supplierId: z.coerce.number().int().positive().optional(), // SUPP-03: lịch sử nhập theo NCC
  from: dateString("Từ ngày").optional(),
  to: dateString("Đến ngày").optional(),
  ...pageFields,
});

export type PurchaseOrderBody = z.infer<typeof purchaseOrderBodySchema>;
export type PurchaseOrderItemInput = z.infer<typeof itemSchema>;
export type ListPurchaseOrdersQuery = z.infer<typeof listPurchaseOrdersQuerySchema>;
