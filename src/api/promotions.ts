import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, ok, paginate, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { TIER_ORDER } from "./loyalty-lib";
import { buildUsageIndex, hhmmToTime, loadPromotions, phaseOf, toView } from "./promo-lib";
import type { Tx } from "./stock-lib";

const PROMOTION_TYPES = ["PRODUCT_DISCOUNT", "FLASH_PRICE", "BUY_X_GET_Y", "COMBO", "ORDER_TIERED", "VOUCHER", "ORDER_GIFT"] as const;
type PromotionType = (typeof PROMOTION_TYPES)[number];

const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Thời gian không hợp lệ");
const money = z.number().min(0, "Số tiền không được âm");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ phải có dạng HH:MM");
const discountType = z.enum(["PERCENT", "FIXED_AMOUNT"]);

const inputSchema = z.object({
  promotionName: z.string().trim().min(1, "Vui lòng nhập tên chương trình"),
  description: z.string().trim().nullish(),
  promotionType: z.enum(PROMOTION_TYPES),
  status: z.enum(["DRAFT", "ACTIVE"]).optional(),
  voucherCode: z.string().trim().nullish(),
  customerId: z.number().int().nullish(),
  applyScope: z.enum(["ALL", "PRODUCT", "BRAND", "CATEGORY"]).nullish(),
  discountType: discountType.nullish(),
  discountValue: z.number().positive("Mức giảm phải lớn hơn 0").nullish(),
  maxDiscountAmount: money.nullish(),
  fixedPrice: money.nullish(),
  comboPrice: money.nullish(),
  buyQuantity: z.number().int().positive("Số món cần mua phải lớn hơn 0").nullish(),
  isRepeatable: z.boolean().optional(),
  minOrderValue: money.optional(),
  minTierId: z.number().int().nullish(),
  startAt: isoDateTime,
  endAt: isoDateTime,
  dailyStartTime: hhmm.nullish(),
  dailyEndTime: hhmm.nullish(),
  weekdays: z.string().regex(/^[1-7](,[1-7])*$/, "Các thứ không hợp lệ").nullish(),
  maxQuantity: z.number().int().positive().nullish(),
  usageLimit: z.number().int().positive("Tổng lượt dùng phải lớn hơn 0").nullish(),
  limitPerCustomer: z.number().int().positive("Lượt dùng mỗi khách phải lớn hơn 0").nullish(),
  items: z.array(z.object({ productId: z.number().int(), role: z.enum(["TARGET", "BUY", "GIFT", "COMBO_ITEM"]), quantity: z.number().int().positive() })).default([]),
  brandIds: z.array(z.number().int()).default([]),
  categoryIds: z.array(z.number().int()).default([]),
  steps: z.array(z.object({
    minOrderValue: money,
    discountType,
    discountValue: z.number().positive("Mức giảm của bậc phải lớn hơn 0"),
    maxDiscountAmount: money.nullish(),
  })).default([]),
});
type Input = z.infer<typeof inputSchema>;

const invalid = (message: string) => new HttpError(422, "PROM_INVALID", message);

/** Cột bắt buộc theo loại (DATABASE.md mục 24) và ràng buộc chung. */
async function validate(input: Input, selfId: number | null) {
  if (new Date(input.endAt) < new Date(input.startAt)) {
    throw new HttpError(422, "PROM_DATE_RANGE_INVALID", "Thời gian kết thúc không được trước thời gian bắt đầu");
  }
  if (input.limitPerCustomer && input.usageLimit && input.limitPerCustomer > input.usageLimit) {
    throw new HttpError(422, "PROM_LIMIT_PER_CUSTOMER_INVALID", "Số lượt mỗi khách không được vượt quá tổng số lượt dùng");
  }
  if (input.discountType === "PERCENT" && (input.discountValue ?? 0) > 100) throw invalid("Mức giảm phần trăm không được vượt quá 100%");
  const roles = (role: string) => input.items.filter((i) => i.role === role);
  switch (input.promotionType) {
    case "PRODUCT_DISCOUNT":
      if (!input.applyScope || !input.discountType || !input.discountValue) throw invalid("Giảm giá sản phẩm cần phạm vi áp dụng, kiểu giảm và mức giảm");
      if (input.applyScope === "PRODUCT" && roles("TARGET").length === 0) throw invalid("Chọn ít nhất một sản phẩm áp dụng");
      if (input.applyScope === "BRAND" && input.brandIds.length === 0) throw invalid("Chọn ít nhất một thương hiệu");
      if (input.applyScope === "CATEGORY" && input.categoryIds.length === 0) throw invalid("Chọn ít nhất một danh mục");
      break;
    case "FLASH_PRICE":
      if (!input.fixedPrice) throw invalid("Đồng giá giờ vàng cần giá đồng giá");
      if (roles("TARGET").length === 0) throw invalid("Chọn ít nhất một sản phẩm áp dụng");
      break;
    case "BUY_X_GET_Y":
      if (!input.buyQuantity) throw invalid("Mua X tặng Y cần số món phải mua");
      if (roles("BUY").length === 0) throw invalid('Chọn ít nhất một sản phẩm nhóm "mua"');
      if (roles("GIFT").length === 0) throw invalid("Chọn ít nhất một sản phẩm quà tặng");
      break;
    case "COMBO":
      if (!input.comboPrice) throw invalid("Combo cần giá cả bộ");
      if (roles("COMBO_ITEM").length < 2) throw invalid("Combo cần ít nhất hai sản phẩm");
      break;
    case "ORDER_TIERED": {
      if (input.steps.length === 0) throw invalid("Bậc thang cần ít nhất một bậc");
      const mins = input.steps.map((s) => s.minOrderValue);
      if (new Set(mins).size !== mins.length) throw invalid("Hai bậc không được cùng ngưỡng đơn hàng");
      break;
    }
    case "ORDER_GIFT":
      if (!input.minOrderValue) throw invalid("Quà theo hóa đơn cần ngưỡng đơn hàng");
      if (roles("GIFT").length === 0) throw invalid("Chọn ít nhất một sản phẩm quà tặng");
      break;
    case "VOUCHER": {
      if (!input.voucherCode) throw invalid("Voucher cần mã nhập tại quầy");
      if (!input.discountType || !input.discountValue) throw invalid("Voucher cần kiểu giảm và mức giảm");
      const dup = await prisma.promotion.findFirst({
        where: { voucherCode: { equals: input.voucherCode, mode: "insensitive" }, ...(selfId ? { id: { not: selfId } } : {}) },
      });
      if (dup) throw new HttpError(409, "PROM_VOUCHER_DUPLICATED", "Mã voucher này đã tồn tại, vui lòng chọn mã khác");
      if (input.customerId != null) {
        const target = await prisma.customer.findUnique({ where: { id: input.customerId } });
        if (!target) throw new HttpError(404, "CUS_NOT_FOUND", "Không tìm thấy khách hàng của voucher riêng");
        if (target.status !== "ACTIVE") throw invalid("Khách hàng đã bị khóa ưu đãi, không gán voucher riêng được");
      }
      break;
    }
  }
  const ids = [...new Set(input.items.map((i) => i.productId))];
  const found = await prisma.product.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw invalid("Có sản phẩm không tồn tại trong danh sách áp dụng");
}

/** Chỉ giữ cột thuộc loại, các cột khác NULL. */
function normalize(input: Input) {
  const t = input.promotionType;
  const only = <T,>(types: readonly PromotionType[], value: T | null | undefined): T | null => (types.includes(t) ? (value ?? null) : null);
  const itemRoles: Record<PromotionType, string[]> = {
    PRODUCT_DISCOUNT: ["TARGET"], FLASH_PRICE: ["TARGET"], BUY_X_GET_Y: ["BUY", "GIFT"], COMBO: ["COMBO_ITEM"], ORDER_TIERED: [], ORDER_GIFT: ["GIFT"], VOUCHER: [],
  };
  return {
    promotionName: input.promotionName,
    description: input.description || null,
    promotionType: t,
    voucherCode: t === "VOUCHER" ? (input.voucherCode?.toUpperCase() ?? null) : null,
    customerId: only(["VOUCHER"], input.customerId),
    applyScope: only(["PRODUCT_DISCOUNT"], input.applyScope),
    discountType: only(["PRODUCT_DISCOUNT", "VOUCHER"], input.discountType),
    discountValue: only(["PRODUCT_DISCOUNT", "VOUCHER"], input.discountValue),
    maxDiscountAmount: only(["PRODUCT_DISCOUNT", "VOUCHER"], input.maxDiscountAmount),
    fixedPrice: only(["FLASH_PRICE"], input.fixedPrice),
    comboPrice: only(["COMBO"], input.comboPrice),
    buyQuantity: only(["BUY_X_GET_Y"], input.buyQuantity),
    isRepeatable: t === "BUY_X_GET_Y" ? Boolean(input.isRepeatable) : false,
    minOrderValue: t === "VOUCHER" || t === "ORDER_GIFT" ? (input.minOrderValue ?? 0) : 0,
    minTierId: input.minTierId ?? null,
    startAt: new Date(input.startAt).toISOString(),
    endAt: new Date(input.endAt).toISOString(),
    dailyStartTime: only(["FLASH_PRICE"], input.dailyStartTime),
    dailyEndTime: only(["FLASH_PRICE"], input.dailyEndTime),
    weekdays: only(["FLASH_PRICE"], input.weekdays),
    maxQuantity: only(["FLASH_PRICE"], input.maxQuantity),
    usageLimit: input.usageLimit ?? null,
    limitPerCustomer: input.limitPerCustomer ?? null,
    items: t === "PRODUCT_DISCOUNT" && input.applyScope !== "PRODUCT" ? [] : input.items.filter((i) => itemRoles[t].includes(i.role)),
    brandIds: t === "PRODUCT_DISCOUNT" && input.applyScope === "BRAND" ? input.brandIds : [],
    categoryIds: t === "PRODUCT_DISCOUNT" && input.applyScope === "CATEGORY" ? input.categoryIds : [],
    steps: t === "ORDER_TIERED" ? input.steps.map((s) => ({ ...s, maxDiscountAmount: s.maxDiscountAmount ?? null })) : [],
  };
}
type Normalized = ReturnType<typeof normalize>;

/** Phần bị khóa sửa khi đã có đơn dùng (luật 10): mọi thứ trừ tên, mô tả, ngày kết thúc. */
function lockedPart(p: Omit<Normalized, "startAt"> & { startAt: string }) {
  const { promotionName: _n, description: _d, endAt: _e, items, brandIds, categoryIds, steps, ...rest } = p;
  const sortedItems = [...items].map((i) => ({ productId: i.productId, role: i.role, quantity: i.quantity }))
    .sort((a, b) => a.role.localeCompare(b.role) || a.productId - b.productId);
  const sortedSteps = steps.map((s) => [s.minOrderValue, s.discountType, s.discountValue, s.maxDiscountAmount ?? null]).sort((a, b) => Number(a[0]) - Number(b[0]));
  const scalars = Object.keys(rest).sort().map((k) => {
    const v = (rest as Record<string, unknown>)[k];
    return [k, k === "startAt" ? new Date(String(v)).getTime() : v];
  });
  return JSON.stringify([scalars, sortedItems, [...brandIds].sort(), [...categoryIds].sort(), sortedSteps]);
}

async function tierIdOfRank(tx: Tx, rank: number | null) {
  if (!rank) return null;
  const code = TIER_ORDER[rank - 1];
  if (!code) return null;
  return (await tx.customerTier.findFirst({ where: { tierCode: code } }))?.id ?? null;
}

async function writePromotion(tx: Tx, data: Normalized, extra: { id?: number; status?: string; createdBy?: number }) {
  const scalar = {
    promotionName: data.promotionName, description: data.description, promotionType: data.promotionType, voucherCode: data.voucherCode,
    customerId: data.customerId, applyScope: data.applyScope, discountType: data.discountType, discountValue: data.discountValue,
    maxDiscountAmount: data.maxDiscountAmount, fixedPrice: data.fixedPrice, comboPrice: data.comboPrice, buyQuantity: data.buyQuantity,
    isRepeatable: data.isRepeatable, minOrderValue: data.minOrderValue, minTierId: await tierIdOfRank(tx, data.minTierId),
    startAt: new Date(data.startAt), endAt: new Date(data.endAt), dailyStartTime: hhmmToTime(data.dailyStartTime),
    dailyEndTime: hhmmToTime(data.dailyEndTime), weekdays: data.weekdays, maxQuantity: data.maxQuantity, usageLimit: data.usageLimit,
    limitPerCustomer: data.limitPerCustomer, ...(extra.status ? { status: extra.status } : {}),
  };
  let id = extra.id;
  if (id) {
    await tx.promotion.update({ where: { id }, data: scalar });
    await Promise.all([
      tx.promotionItem.deleteMany({ where: { promotionId: id } }),
      tx.promotionBrand.deleteMany({ where: { promotionId: id } }),
      tx.promotionCategory.deleteMany({ where: { promotionId: id } }),
      tx.promotionStep.deleteMany({ where: { promotionId: id } }),
    ]);
  } else {
    id = (await tx.promotion.create({ data: { ...scalar, createdBy: extra.createdBy as number } })).id;
  }
  // Gộp trùng (cùng SP + vai trò) vì khóa chính là (promotion_id, product_id, role)
  const items = new Map<string, Normalized["items"][number]>();
  for (const i of data.items) {
    const key = `${i.productId}|${i.role}`;
    items.set(key, { ...i, quantity: (items.get(key)?.quantity ?? 0) + i.quantity });
  }
  await tx.promotionItem.createMany({ data: [...items.values()].map((i) => ({ promotionId: id!, ...i })) });
  await tx.promotionBrand.createMany({ data: [...new Set(data.brandIds)].map((brandId) => ({ promotionId: id!, brandId })) });
  await tx.promotionCategory.createMany({ data: [...new Set(data.categoryIds)].map((categoryId) => ({ promotionId: id!, categoryId })) });
  await tx.promotionStep.createMany({ data: data.steps.map((s) => ({ promotionId: id!, ...s })) });
  return id;
}

async function viewOf(id: number, now: Date) {
  const [p] = await loadPromotions(prisma, { id });
  if (!p) throw notFound("PROM_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  return toView(p, now, await buildUsageIndex());
}

async function findPromotion(id: string) {
  const [p] = await loadPromotions(prisma, { id: /^\d+$/.test(id) ? Number(id) : -1 });
  if (!p) throw notFound("PROM_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  return p;
}

export const promotionRoutes: Route[] = [
  {
    method: "GET",
    path: "/promotions",
    permission: "PROMOTION_VIEW",
    handler: async ({ query, now }) => {
      const kw = keywordOf(query);
      const type = filterOf(query, "type");
      const status = filterOf(query, "status");
      const phase = filterOf(query, "phase");
      const usage = await buildUsageIndex();
      const items = (await loadPromotions())
        .filter((p) => (!kw || (p.voucherCode ?? "").toLowerCase().includes(kw) || p.promotionName.toLowerCase().includes(kw))
          && (!type || p.promotionType === type) && (!status || p.status === status) && (!phase || phaseOf(p, now) === phase))
        .sort((a, b) => b.id - a.id)
        .map((p) => toView(p, now, usage));
      return ok(paginate(items, query, 12), "Lấy danh sách khuyến mãi thành công");
    },
  },
  {
    method: "GET",
    path: "/promotions/:id",
    permission: "PROMOTION_VIEW",
    handler: async ({ params, now }) => ok(toView(await findPromotion(params.id), now, await buildUsageIndex()), "Lấy chương trình khuyến mãi thành công"),
  },
  {
    method: "POST",
    path: "/promotions",
    permission: "PROMOTION_MANAGE",
    handler: async ({ body, user, now }) => {
      const input = parseBody(inputSchema, body);
      await validate(input, null);
      const id = await prisma.$transaction((tx) => writePromotion(tx, normalize(input), { status: input.status ?? "DRAFT", createdBy: user.id }));
      return ok(await viewOf(id, now), "Tạo chương trình khuyến mãi thành công", 201);
    },
  },
  {
    method: "PUT",
    path: "/promotions/:id",
    permission: "PROMOTION_MANAGE",
    handler: async ({ params, body, now }) => {
      const input = parseBody(inputSchema, body);
      const target = await findPromotion(params.id);
      await validate(input, target.id);
      const next = normalize(input);
      const usage = await buildUsageIndex();
      if ((usage.used.get(target.id) ?? 0) > 0) {
        const current = { ...target, startAt: new Date(target.startAt).toISOString(), endAt: new Date(target.endAt).toISOString() };
        const pick = (o: typeof current | Normalized) => ({
          promotionName: o.promotionName, description: o.description, promotionType: o.promotionType, voucherCode: o.voucherCode,
          customerId: o.customerId, applyScope: o.applyScope, discountType: o.discountType, discountValue: o.discountValue,
          maxDiscountAmount: o.maxDiscountAmount, fixedPrice: o.fixedPrice, comboPrice: o.comboPrice, buyQuantity: o.buyQuantity,
          isRepeatable: o.isRepeatable, minOrderValue: o.minOrderValue, minTierId: o.minTierId, startAt: o.startAt, endAt: o.endAt,
          dailyStartTime: o.dailyStartTime, dailyEndTime: o.dailyEndTime, weekdays: o.weekdays, maxQuantity: o.maxQuantity,
          usageLimit: o.usageLimit, limitPerCustomer: o.limitPerCustomer, items: o.items, brandIds: o.brandIds, categoryIds: o.categoryIds,
          steps: o.steps.map((s) => ({ minOrderValue: s.minOrderValue, discountType: s.discountType, discountValue: s.discountValue, maxDiscountAmount: s.maxDiscountAmount ?? null })),
        });
        if (lockedPart(pick(next) as Normalized) !== lockedPart(pick(current) as unknown as Normalized)) {
          throw new HttpError(409, "PROM_FIELD_LOCKED", "Chương trình đã có đơn dùng: chỉ được đổi tên, mô tả, ngày kết thúc hoặc tạm dừng");
        }
      }
      const status = input.status && target.status === "DRAFT" ? input.status : undefined;
      await prisma.$transaction((tx) => writePromotion(tx, next, { id: target.id, status }));
      return ok(await viewOf(target.id, now), "Cập nhật chương trình khuyến mãi thành công");
    },
  },
  {
    method: "PATCH",
    path: "/promotions/:id/status",
    permission: "PROMOTION_MANAGE",
    handler: async ({ params, body, now }) => {
      const { status } = parseBody(z.object({ status: z.enum(["ACTIVE", "PAUSED"]) }), body);
      const target = await findPromotion(params.id);
      if (target.status === status) throw new HttpError(409, "PROM_STATUS_INVALID", "Chương trình đã ở trạng thái này");
      if (status === "PAUSED" && target.status !== "ACTIVE") {
        throw new HttpError(409, "PROM_STATUS_INVALID", "Chỉ chương trình đang kích hoạt mới tạm dừng được");
      }
      await prisma.promotion.update({ where: { id: target.id }, data: { status } });
      return ok(await viewOf(target.id, now), status === "PAUSED" ? "Đã tạm dừng chương trình" : "Đã kích hoạt chương trình");
    },
  },
];
