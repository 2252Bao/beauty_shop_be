import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, ok, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { defaultPolicy, readSettings } from "./loyalty-lib";

export const SETTING_META = {
  POINT_EARN_AMOUNT: { description: "Số tiền (đ) khách trả để được 1 điểm", kind: "number" },
  POINT_REDEEM_VALUE: { description: "Giá trị 1 điểm khi đổi (đ)", kind: "number" },
  POINT_MAX_REDEEM_PERCENT: { description: "Tối đa % giá trị đơn được trừ bằng điểm", kind: "number" },
  STORE_NAME: { description: "Tên cửa hàng in trên hóa đơn", kind: "text" },
  STORE_ADDRESS: { description: "Địa chỉ in trên hóa đơn", kind: "text" },
  STORE_PHONE: { description: "Số điện thoại in trên hóa đơn", kind: "text" },
} as const;
type SettingKey = keyof typeof SETTING_META;
const KEYS = Object.keys(SETTING_META) as SettingKey[];

const updateSchema = z.object({
  settings: z.record(z.string(), z.string()).default({}),
  maxReturnDays: z.number().int().min(0, "Số ngày đổi trả không được âm").max(365, "Tối đa 365 ngày").optional(),
});

async function settingsData() {
  const stored = await readSettings();
  const policy = await defaultPolicy();
  return {
    settings: KEYS.map((key) => ({ key, value: stored[key] ?? "", ...SETTING_META[key] })),
    maxReturnDays: policy.maxReturnDays,
  };
}

export const settingsRoutes: Route[] = [
  {
    method: "GET",
    path: "/settings/store",
    handler: async () => {
      const s = await readSettings();
      return ok({ name: s.STORE_NAME ?? "", address: s.STORE_ADDRESS ?? "", phone: s.STORE_PHONE ?? "" }, "Lấy thông tin cửa hàng thành công");
    },
  },
  {
    method: "GET",
    path: "/settings",
    permission: "SYSTEM_SETTINGS_MANAGE",
    handler: async () => ok(await settingsData(), "Lấy cấu hình hệ thống thành công"),
  },
  {
    method: "PUT",
    path: "/settings",
    permission: "SYSTEM_SETTINGS_MANAGE",
    handler: async ({ body, user, ip }) => {
      const input = parseBody(updateSchema, body);
      const stored = await readSettings();
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      const writes: { key: SettingKey; value: string }[] = [];
      for (const [key, raw] of Object.entries(input.settings)) {
        if (!KEYS.includes(key as SettingKey)) throw new HttpError(422, "SET_KEY_UNKNOWN", `Không có tham số cấu hình ${key}`);
        const value = raw.trim();
        const meta = SETTING_META[key as SettingKey];
        if (meta.kind === "number") {
          const n = Number(value);
          if (!Number.isInteger(n) || n < 1) {
            throw new HttpError(422, "SET_VALUE_INVALID", `${meta.description}: phải là số nguyên từ 1 trở lên`);
          }
          if (key === "POINT_MAX_REDEEM_PERCENT" && n > 100) {
            throw new HttpError(422, "SET_VALUE_INVALID", "Tỷ lệ điểm tối đa không được vượt quá 100%");
          }
        } else if (!value) {
          throw new HttpError(422, "SET_VALUE_INVALID", `${meta.description}: không được để trống`);
        }
        if (stored[key] !== value) {
          before[key] = stored[key] ?? null;
          after[key] = value;
          writes.push({ key: key as SettingKey, value });
        }
      }
      const policy = await defaultPolicy();
      const policyChanged = input.maxReturnDays !== undefined && policy.maxReturnDays !== input.maxReturnDays;
      if (policyChanged) {
        before.max_return_days = policy.maxReturnDays;
        after.max_return_days = input.maxReturnDays;
      }
      await prisma.$transaction(async (tx) => {
        for (const w of writes) {
          await tx.systemSetting.upsert({
            where: { settingKey: w.key },
            create: { settingKey: w.key, settingValue: w.value, description: SETTING_META[w.key].description, updatedBy: user.id },
            update: { settingValue: w.value, updatedBy: user.id },
          });
        }
        if (policyChanged) await tx.returnPolicy.update({ where: { id: policy.id }, data: { maxReturnDays: input.maxReturnDays } });
        if (writes.length > 0 || policyChanged) {
          await writeAudit(tx, user, {
            action: "UPDATE_SETTING", module: "SETTING", entityType: "SYSTEM_SETTINGS", details: { before, after },
          }, ip);
        }
      });
      return ok(await settingsData(), "Đã lưu cấu hình hệ thống");
    },
  },
];
