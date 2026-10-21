import { z } from "zod";

export const createCustomerSchema = z.object({
  fullName: z.string().min(1, "Họ và tên là bắt buộc"),
  phoneNumber: z.string().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10-11 số)"),
  email: z.string().email("Email không đúng định dạng").optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  skinType: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const listCustomersQuerySchema = z.object({
  keyword: z.string().optional(),
  tierId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});