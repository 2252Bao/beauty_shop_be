/**
 * Thời gian: mọi mốc trả cho FE là ISO kèm múi giờ Việt Nam (`2026-11-08T09:30:00+07:00`),
 * ngày thuần là `YYYY-MM-DD` theo giờ Việt Nam. Cột DATE của Prisma là 00:00 UTC.
 */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Date → ISO giờ Việt Nam. */
export function isoVN(d: Date): string;
export function isoVN(d: Date | null | undefined): string | null;
export function isoVN(d: Date | null | undefined): string | null {
  if (!d) return null;
  const v = new Date(d.getTime() + VN_OFFSET_MS);
  return (
    `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}` +
    `T${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}:${pad(v.getUTCSeconds())}+07:00`
  );
}

/** Ngày (theo giờ VN) của một mốc thời gian, `YYYY-MM-DD`. */
export function dayVN(d: Date = new Date()): string {
  return isoVN(d).slice(0, 10);
}

/** Cột DATE (00:00 UTC) → `YYYY-MM-DD`. */
export function dateOnly(d: Date): string;
export function dateOnly(d: Date | null | undefined): string | null;
export function dateOnly(d: Date | null | undefined): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

/** `YYYY-MM-DD` → Date cho cột DATE. */
export const parseDateOnly = (s: string): Date => new Date(`${s}T00:00:00.000Z`);

export const startOfDayVN = (s: string): Date => new Date(`${s}T00:00:00.000+07:00`);
export const endOfDayVN = (s: string): Date => new Date(`${s}T23:59:59.999+07:00`);

export function addDaysStr(s: string, n: number): string {
  const d = parseDateOnly(s);
  d.setUTCDate(d.getUTCDate() + n);
  return dateOnly(d);
}

export const addMinutes = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);

export function isValidDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDateOnly(s);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** `yyyymmdd` theo giờ VN, dùng cho mã chứng từ. */
export const compactDayVN = (d: Date = new Date()) => dayVN(d).replace(/-/g, "");
