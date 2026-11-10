import { z } from "zod";
import { dateString, optionalText, pageFields } from "../../utils/zod";

// Định danh trên URL là poCode
export const poCodeParamSchema = z.object({
  poCode: z.string().trim().min(1, "Mã phiếu nhập là bắt buộc").max(50).toUpperCase(),
});

// Contract UC-STK-01: mỗi dòng gồm sku, lotCode, mfgDate (tùy chọn), expDate, quantity, costPrice
const itemSchema = z.object({
  sku: z.string().trim().min(1, "SKU là bắt buộc").max(50, "SKU tối đa 50 ký tự").toUpperCase(),
  lotCode: z.string().trim().min(1, "Mã lô là bắt buộc").max(50, "Mã lô tối đa 50 ký tự").toUpperCase(),
  mfgDate: dateString("Ngày sản xuất").nullish(),
  expDate: dateString("Hạn dùng"),
  quantity: z
    .number("Số lượng là bắt buộc")
    .int("Số lượng phải là số nguyên")
    .positive("Số lượng phải lớn hơn 0")
    .max(1_000_000, "Số lượng quá lớn"),
  costPrice: z.number("Giá nhập là bắt buộc").min(0, "Giá nhập phải ≥ 0").max(9_999_999_999, "Giá nhập quá lớn"),
});

// Dùng cho cả tạo mới (POST) và thay toàn bộ nội dung phiếu nháp (PUT).
// saveAsDraft = true: lưu nháp, chưa tăng tồn. false (mặc định): ghi nhận nhập kho ngay.
export const purchaseOrderBodySchema = z.object({
  supplierCode: z.string().trim().min(1, "Nhà cung cấp là bắt buộc").max(50).toUpperCase(),
  saveAsDraft: z.boolean("saveAsDraft phải là true hoặc false").default(false),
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
  supplierCode: z.string().trim().toUpperCase().optional(),
  from: dateString("Từ ngày").optional(),
  to: dateString("Đến ngày").optional(),
  ...pageFields,
});

export type PurchaseOrderBody = z.infer<typeof purchaseOrderBodySchema>;
export type PurchaseOrderItemInput = z.infer<typeof itemSchema>;
export type ListPurchaseOrdersQuery = z.infer<typeof listPurchaseOrdersQuerySchema>;
