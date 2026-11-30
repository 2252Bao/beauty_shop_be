import type { z } from "zod";

/** Envelope trả về, đúng `ApiSuccessResponse` / `ApiErrorResponse` của FE (API-CONTRACT.md). */
export interface ApiResult {
  status: number;
  body: { success: true; message?: string; data: unknown } | {
    success: false;
    errorCode: string;
    message: string;
    errors?: { field: string; message: string }[];
  };
}

/** Lỗi nghiệp vụ: router trả envelope lỗi, transaction (nếu có) bị hủy. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly errorCode: string,
    message: string,
    public readonly errors?: { field: string; message: string }[],
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function ok<T>(data: T, message?: string, status = 200): ApiResult {
  return { status, body: { success: true, message, data } };
}

export const created = <T>(data: T, message?: string) => ok(data, message, 201);

/** Trả lỗi nhưng vẫn giữ các thay đổi đã ghi (ví dụ tăng số lần đăng nhập sai). */
export function fail(status: number, errorCode: string, message: string): ApiResult {
  return { status, body: { success: false, errorCode, message } };
}

export const notFound = (errorCode: string, message: string) => new HttpError(404, errorCode, message);

/** Kiểm body bằng Zod; sai thì 400 `COMMON_VALIDATION_FAILED` kèm lỗi theo trường. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new HttpError(400, "COMMON_VALIDATION_FAILED", errors[0]?.message ?? "Dữ liệu không hợp lệ", errors);
  }
  return result.data;
}

export interface PageArgs {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export function pageArgs(query: URLSearchParams, defaultPageSize = 20): PageArgs {
  const page = Math.max(1, Number(query.get("page")) || 1);
  const pageSize = Math.max(1, Math.min(1000, Number(query.get("pageSize")) || defaultPageSize));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

/** Phân trang mảng đã lọc trong bộ nhớ (dùng khi điều kiện lọc là trường tính). */
export function paginate<T>(items: T[], query: URLSearchParams, defaultPageSize = 20) {
  const { page, pageSize, skip } = pageArgs(query, defaultPageSize);
  return { items: items.slice(skip, skip + pageSize), page, pageSize, totalItems: items.length };
}

export const keywordOf = (query: URLSearchParams) => (query.get("keyword") ?? "").trim().toLowerCase();

/** Giá trị lọc: bỏ rỗng và `ALL`. */
export function filterOf(query: URLSearchParams, key: string): string | null {
  const v = (query.get(key) ?? "").trim();
  return v && v !== "ALL" ? v : null;
}

export const sameText = (a: string | undefined | null, b: string | undefined | null) =>
  (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

export const includesText = (haystack: (string | null | undefined)[], kw: string) =>
  !kw || haystack.some((h) => (h ?? "").toLowerCase().includes(kw));

/** Decimal / bigint của Prisma → number. */
export function num(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  return Number(String(v));
}

export function numOrNull(v: unknown): number | null {
  return v === null || v === undefined ? null : num(v);
}

/** Tham số đường dẫn là số nguyên dương; sai thì 404 với mã lỗi của tài nguyên. */
export function idParam(value: string | undefined, errorCode: string, message: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw notFound(errorCode, message);
  return n;
}
