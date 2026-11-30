import { z } from "zod";

export const revenuePresetSchema = z.enum(["TODAY", "LAST_7_DAYS", "THIS_MONTH", "CUSTOM"]);

export const executiveDashboardQuerySchema = z.object({
  preset: revenuePresetSchema.default("TODAY"),
  from_date: z.string().date().optional(),
  to_date: z.string().date().optional(),
  store_id: z.string().trim().min(1).max(50).optional(),
  brand_id: z.string().trim().min(1).max(50).optional(),
}).refine(
  (query) => query.preset !== "CUSTOM" || (!!query.from_date && !!query.to_date),
  { message: "from_date và to_date bắt buộc khi preset=CUSTOM", path: ["from_date"] },
).refine(
  (query) => !query.from_date || !query.to_date || query.from_date <= query.to_date,
  { message: "from_date không được lớn hơn to_date", path: ["from_date"] },
);

export const orderHistoryQuerySchema = z.object({
  preset: revenuePresetSchema.default("TODAY"),
  from_date: z.string().date().optional(),
  to_date: z.string().date().optional(),
  keyword: z.string().trim().max(100).optional(),
  status: z.enum(["ALL", "COMPLETED", "DRAFT", "WAITING_FOR_PAYMENT", "CANCELLED"]).default("ALL"),
  payment_method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "VIETQR", "CARD_POS"]).optional(),
  shift_code: z.string().trim().max(50).optional(),
  cashier_id: z.coerce.number().int().positive().optional(),
  has_return_exchange: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  is_vip: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  has_voucher_or_gift: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().positive().max(100).default(20),
}).refine(
  (query) => query.preset !== "CUSTOM" || (!!query.from_date && !!query.to_date),
  { message: "from_date và to_date bắt buộc khi preset=CUSTOM", path: ["from_date"] },
);

export const employeePerformanceQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  chart_week: z.string().regex(/^\d{4}-W\d{2}$/).optional(),
});

export const periodSchema = z.enum(["TODAY", "THIS_WEEK", "THIS_MONTH", "THIS_QUARTER"]);

export const reportDateQuerySchema = z.object({
  period: periodSchema.optional(),
  fromDate: z.string().date().optional(),
  from_date: z.string().date().optional(),
  toDate: z.string().date().optional(),
  to_date: z.string().date().optional(),
}).refine(
  (query) => {
    const from = query.fromDate ?? query.from_date;
    const to = query.toDate ?? query.to_date;
    return !from || !to || from <= to;
  },
  { message: "Ngày bắt đầu không được lớn hơn ngày kết thúc", path: ["fromDate"] },
);

export const salesReportQuerySchema = reportDateQuerySchema.safeExtend({
  shiftId: z.coerce.number().int().positive().optional(),
  shift_id: z.coerce.number().int().positive().optional(),
  cashierId: z.coerce.number().int().positive().optional(),
  cashier_id: z.coerce.number().int().positive().optional(),
});

export const purchasesReportQuerySchema = reportDateQuerySchema.safeExtend({
  supplierCode: z.string().trim().min(1).max(50).optional(),
  supplier_code: z.string().trim().min(1).max(50).optional(),
});

export const productReportQuerySchema = reportDateQuerySchema.safeExtend({
  type: z.enum(["TOP_SELLING", "SLOW_MOVING"]).default("TOP_SELLING"),
});

export const comparisonQuerySchema = z.object({
  fromDate: z.string().date(),
  toDate: z.string().date(),
  compareType: z.enum(["PREVIOUS_PERIOD", "SAME_PERIOD_LAST_YEAR"]).default("PREVIOUS_PERIOD"),
}).refine(
  (query) => query.fromDate <= query.toDate,
  { message: "Ngày bắt đầu không được lớn hơn ngày kết thúc", path: ["fromDate"] },
);

export const reportExportQuerySchema = reportDateQuerySchema.safeExtend({
  format: z.literal("XLSX"),
  period: periodSchema.optional(),
});

export type ExecutiveDashboardQuery = z.infer<typeof executiveDashboardQuerySchema>;
export type OrderHistoryQuery = z.infer<typeof orderHistoryQuerySchema>;
export type EmployeePerformanceQuery = z.infer<typeof employeePerformanceQuerySchema>;
export type ReportDateQuery = z.infer<typeof reportDateQuerySchema>;
export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;
export type PurchasesReportQuery = z.infer<typeof purchasesReportQuerySchema>;
export type ProductReportQuery = z.infer<typeof productReportQuerySchema>;
export type ComparisonQuery = z.infer<typeof comparisonQuerySchema>;
export type ReportExportQuery = z.infer<typeof reportExportQuerySchema>;
