import { z } from "zod";
import { isValidDateString } from "./date";

/** Chuỗi tùy chọn: cắt khoảng trắng, chuỗi rỗng → null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .transform((v) => (v === "" ? null : v))
    .nullish();

/** Ngày dạng YYYY-MM-DD. */
export const dateString = (label = "Ngày") =>
  z.string().trim().refine(isValidDateString, `${label} không hợp lệ (định dạng YYYY-MM-DD)`);

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive("ID không hợp lệ"),
});

export const pageFields = {
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
};
