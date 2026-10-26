const VN_TZ = "Asia/Ho_Chi_Minh";

/** Ngày hôm nay theo giờ Việt Nam, dạng "YYYY-MM-DD" (server chạy múi giờ nào cũng đúng). */
export function todayVN(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: VN_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isValidDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Cột DATE của Prisma là Date lúc 00:00 UTC. Đổi qua lại với chuỗi "YYYY-MM-DD". */
export const dateOnly = (d: Date): string => d.toISOString().slice(0, 10);
export const parseDateOnly = (s: string): Date => new Date(`${s}T00:00:00.000Z`);

export function addDays(s: string, n: number): string {
  const d = parseDateOnly(s);
  d.setUTCDate(d.getUTCDate() + n);
  return dateOnly(d);
}

/** Số ngày từ `from` đến `to` (âm nếu `to` đứng trước `from`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / 86_400_000);
}

/** Đầu/cuối ngày theo giờ Việt Nam, dùng để lọc cột timestamp. */
export const startOfDayVN = (s: string): Date => new Date(`${s}T00:00:00.000+07:00`);
export const endOfDayVN = (s: string): Date => new Date(`${s}T23:59:59.999+07:00`);
