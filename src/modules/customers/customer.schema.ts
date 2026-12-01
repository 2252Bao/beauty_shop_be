import { z } from "zod";

const customerFields = z.object({
  fullName: z.string().min(1, "Họ và tên là bắt buộc"),
  phoneNumber: z.string().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10-11 số)").optional(),
  phone: z.string().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10-11 số)").optional(),
  email: z.string().trim().toLowerCase().email("Email không hợp lệ").optional().nullable(),
  dateOfBirth: z.string().date().optional().nullable(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional().nullable(),
  address: z.string().trim().max(255).optional().nullable(),
  skinType: z.string().trim().max(50).optional().nullable(),
});

export const createCustomerSchema = customerFields.superRefine((data, ctx) => {
  if (!data.phoneNumber && !data.phone) {
    ctx.addIssue({ code: "custom", message: "Số điện thoại là bắt buộc", path: ["phoneNumber"] });
  }
});

export const updateCustomerSchema = customerFields.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Cần ít nhất một trường để cập nhật" },
);

export const lockCustomerSchema = z.object({
  forceLock: z.boolean().default(false),
});

export const customerCodeParamSchema = z.object({
  customerCode: z.string().trim().min(1).max(50),
});

export const listCustomersQuerySchema = z.object({
  keyword: z.string().optional(),
  tierId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});