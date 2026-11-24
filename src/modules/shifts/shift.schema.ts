import { z } from "zod";

export const openShiftSchema = z.object({
  openingCash: z.number().finite().nonnegative().max(9999999999.99),
});

export const shiftIdParamSchema = z.object({
  shiftId: z.coerce.number().int().positive(),
});

export const cashMovementSchema = z.object({
  type: z.enum(["CASH_IN", "CASH_OUT"]),
  amount: z.number().finite().positive().max(9999999999.99),
  reason: z.string().trim().min(1).max(255),
});

export const closeShiftSchema = z.object({
  actualCash: z.number().finite().nonnegative().max(9999999999.99),
  note: z.string().trim().max(2000).optional(),
});

export const shiftListQuerySchema = z.object({
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
}).refine(
  (query) => !query.fromDate || !query.toDate || query.fromDate <= query.toDate,
  { message: "fromDate không được lớn hơn toDate", path: ["fromDate"] },
);

export type OpenShiftInput = z.infer<typeof openShiftSchema>;
export type ShiftListQuery = z.infer<typeof shiftListQuerySchema>;
