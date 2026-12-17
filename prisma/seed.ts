/**
 * Seed dữ liệu mẫu, giống hệt mock của FE (SE100-FE/client/src/mocks) để demo được ngay.
 * Dữ liệu lấy từ prisma/seed-data.json (xuất bằng scripts/export-fe-seed.ts); mọi ngày được dời
 * theo hôm nay để hạn dùng, cận hạn, báo cáo 30 ngày luôn có ý nghĩa.
 *
 *   npm run db:seed            # chỉ chạy khi database còn trống
 *   npm run db:seed -- --reset # XÓA toàn bộ dữ liệu rồi seed lại (chỉ dùng cho database local)
 *
 * Mật khẩu chung của tài khoản mẫu: biến môi trường SEED_COMMON_PASSWORD, mặc định như mock FE (Password@123).
 */
import "dotenv/config";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { PrismaClient, Prisma } from "@prisma/client";
import { ALL_PERMISSIONS, PERMISSION_DEFINITIONS } from "../src/domain/permissions";

const prisma = new PrismaClient();
const DAY_MS = 86_400_000;

type AnyRec = Record<string, any>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

/** Dời mọi chuỗi ngày/giờ trong JSON đi `days` ngày. */
function shiftDates<T>(value: T, days: number): T {
  if (days === 0) return value;
  if (typeof value === "string") {
    if (DATE_RE.test(value)) {
      const d = new Date(`${value}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + days);
      return d.toISOString().slice(0, 10) as T;
    }
    if (ISO_RE.test(value)) {
      const m = value.match(/(Z|[+-]\d{2}:\d{2})$/);
      const zone = m ? m[1] : "+07:00";
      const t = new Date(m ? value : `${value}+07:00`).getTime() + days * DAY_MS;
      // Giữ nguyên dạng giờ VN
      const v = new Date(t + 7 * 3600_000).toISOString().slice(0, 19);
      return (zone === "Z" ? new Date(t).toISOString() : `${v}+07:00`) as T;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, days)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, days)])) as T;
  }
  return value;
}

const dateOnly = (s: string | null | undefined) => (s ? new Date(`${s.slice(0, 10)}T00:00:00.000Z`) : null);
const ts = (s: string | null | undefined) => {
  const d = s ? new Date(s) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const hhmm = (s: string | null | undefined) => (s ? new Date(`1970-01-01T${s}:00.000Z`) : null);
/** "18/02/2023" hoặc "2023-02-18" → Date. */
function joinedDate(s: string | undefined): Date | undefined {
  if (!s) return undefined;
  const vn = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return new Date(vn ? `${vn[3]}-${vn[2]}-${vn[1]}T00:00:00+07:00` : `${s.slice(0, 10)}T00:00:00+07:00`);
}

const APP_TABLES = [
  "AUDIT_LOGS", "POINT_HISTORIES", "CASH_MOVEMENTS", "RETURN_ORDER_DETAILS", "RETURN_ORDERS", "ORDER_DETAILS", "ORDERS",
  "CASHIER_SHIFTS", "PROMOTION_STEPS", "PROMOTION_CATEGORIES", "PROMOTION_BRANDS", "PROMOTION_ITEMS", "PROMOTIONS",
  "STOCK_MOVEMENTS", "DISPOSAL_DISCONTINUE_PRODUCTS", "DISPOSAL_DETAILS", "DISPOSAL_REQUESTS", "INVENTORY_CHECK_VERIFIED_LOTS",
  "INVENTORY_CHECK_SCOPES", "INVENTORY_CHECK_DETAILS", "INVENTORY_CHECKS", "TRANSFER_NOTE_ITEMS", "TRANSFER_NOTES", "PURCHASE_ORDER_DETAILS", "PURCHASE_ORDERS", "BATCHES", "PRODUCT_IMAGES", "PRODUCTS",
  "CATEGORIES", "BRANDS", "SUPPLIERS", "CUSTOMERS", "CUSTOMER_TIERS", "RETURN_POLICY_RULES", "RETURN_POLICIES", "SYSTEM_SETTINGS",
  "REFRESH_TOKENS", "USER_ROLES", "ROLE_PERMISSIONS", "ROLES", "PERMISSIONS", "USERS", "IDEMPOTENCY_KEYS",
];

/** Đặt lại sequence của cột id sau khi chèn id tường minh. */
async function resetSequences() {
  const rows = await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND column_default LIKE 'nextval%'`;
  for (const r of rows) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${r.table_name}"', '${r.column_name}'), COALESCE((SELECT MAX("${r.column_name}") FROM "${r.table_name}"), 0) + 1, false)`,
    );
  }
}

const TIER_ORDER = ["BRONZE", "SILVER", "GOLD", "DIAMOND"];
const TIER_NAMES: Record<string, string> = { BRONZE: "Hạng Đồng", SILVER: "Hạng Bạc", GOLD: "Hạng Vàng", DIAMOND: "Hạng Kim Cương" };
const SETTING_DESCRIPTIONS: Record<string, string> = {
  POINT_EARN_AMOUNT: "Số tiền (đ) khách trả để được 1 điểm",
  POINT_REDEEM_VALUE: "Giá trị 1 điểm khi đổi (đ)",
  POINT_MAX_REDEEM_PERCENT: "Tối đa % giá trị đơn được trừ bằng điểm",
  STORE_NAME: "Tên cửa hàng in trên hóa đơn",
  STORE_ADDRESS: "Địa chỉ in trên hóa đơn",
  STORE_PHONE: "Số điện thoại in trên hóa đơn",
};

async function main() {
  const reset = process.argv.includes("--reset");
  const file = path.join(__dirname, "seed-data.json");
  const raw = JSON.parse(fs.readFileSync(file, "utf-8")) as { generatedAt: string; seedPassword: string; tables: AnyRec };
  const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(vnDay(new Date())) - Date.parse(vnDay(new Date(raw.generatedAt)))) / DAY_MS);
  const t = shiftDates(raw.tables, days);

  if ((await prisma.user.count()) > 0) {
    if (!reset) {
      console.log("Database đã có dữ liệu. Chạy `npm run db:seed -- --reset` để xóa và seed lại (chỉ database local).");
      return;
    }
    await prisma.$executeRawUnsafe(`TRUNCATE ${APP_TABLES.map((x) => `"${x}"`).join(", ")} RESTART IDENTITY CASCADE`);
  }
  const password = process.env.SEED_COMMON_PASSWORD || raw.seedPassword;
  const passwordHash = await bcrypt.hash(password, 10);

  // ---- Phân quyền ----
  await prisma.permission.createMany({
    data: ALL_PERMISSIONS.map((code, i) => ({
      id: i + 1, permissionCode: code, permissionName: PERMISSION_DEFINITIONS[code].name, module: PERMISSION_DEFINITIONS[code].module,
      description: PERMISSION_DEFINITIONS[code].uc,
    })),
  });
  for (const r of t.roles) {
    await prisma.role.create({
      data: {
        id: r.id, roleCode: r.roleCode, roleName: r.roleName, description: r.description, isSystem: r.isSystem, shortCode: r.shortCode,
        badgeNote: r.badgeNote, rolePermissions: { create: r.permissionIds.filter((p: number) => p > 0).map((permissionId: number) => ({ permissionId })) },
      },
    });
  }
  const roleId = new Map<string, number>(t.roles.map((r: AnyRec) => [r.roleCode, r.id]));
  for (const u of t.users) {
    await prisma.user.create({
      data: {
        id: u.id, employeeCode: u.employeeCode, username: u.username, email: u.email, fullName: u.fullName, phoneNumber: u.phoneNumber,
        passwordHash, status: u.status, mustChangePassword: Boolean(u.mustChangePassword), failedLoginCount: u.failedLoginCount ?? 0,
        jobTitle: u.jobTitle ?? null, lockReason: u.lockReason ?? null, lockedAt: u.status === "LOCKED" ? ts(u.lockedDate) ?? new Date() : null,
        userRoles: { create: u.roles.map((code: string) => ({ roleId: roleId.get(code)! })) },
      },
    });
  }

  // ---- Cấu hình, chính sách, hạng thẻ ----
  await prisma.systemSetting.createMany({
    data: Object.entries(t.systemSettings as Record<string, string>).map(([k, v]) => ({ settingKey: k, settingValue: v, description: SETTING_DESCRIPTIONS[k] ?? null })),
  });
  await prisma.returnPolicy.createMany({
    data: t.returnPolicies.map((p: AnyRec) => ({ id: p.id, policyName: p.policyName, maxReturnDays: p.maxReturnDays, isDefault: p.isDefault, status: p.status })),
  });
  for (const tier of t.loyaltyConfig.tiers) {
    await prisma.customerTier.create({
      data: {
        id: TIER_ORDER.indexOf(tier.tier) + 1, tierCode: tier.tier, tierName: TIER_NAMES[tier.tier], minSpend: tier.minSpend,
        discountRate: (tier.discountPercent ?? 0) / 100,
      },
    });
  }

  // ---- Danh mục, thương hiệu, sản phẩm ----
  await prisma.category.createMany({ data: t.categories.map((c: AnyRec) => ({ id: c.id, categoryCode: c.categoryCode, categoryName: c.categoryName, description: c.description ?? null, status: c.status ?? "ACTIVE" })) });
  await prisma.brand.createMany({ data: t.brands.map((b: AnyRec) => ({ id: b.id, brandCode: b.brandCode, brandName: b.brandName, description: b.description ?? null, status: b.status ?? "ACTIVE" })) });
  const catId = new Map<string, number>(t.categories.map((c: AnyRec) => [c.categoryCode, c.id]));
  const brandId = new Map<string, number>(t.brands.map((b: AnyRec) => [b.brandCode, b.id]));
  for (const p of t.products) {
    const images: { url: string }[] = (p.images ?? []).length ? p.images : p.imageUrl ? [{ url: p.imageUrl }] : [];
    await prisma.product.create({
      data: {
        id: p.id, sku: p.sku, barcode: p.barcode || null, productName: p.productName, categoryId: catId.get(p.categoryCode)!, brandId: brandId.get(p.brandCode)!,
        unit: p.unit, volume: p.volume ?? null, skinType: Array.isArray(p.skinType) ? p.skinType : p.skinType ? [p.skinType] : [],
        retailPrice: p.retailPrice, taxRate: p.taxRate, minStockAlert: p.minStockAlert ?? 5, description: p.description ?? null,
        imageUrl: images[0]?.url ?? null, isSellable: p.isSellable !== false, status: p.status, packagingDetail: p.packagingDetail ?? null,
        shelfLifeMonths: p.shelfLifeMonths ?? null, shelfLifeValue: p.shelfLifeValue ?? null, shelfLifeUnit: p.shelfLifeUnit ?? null,
        expiryWarningDays: p.expiryWarningDays ?? 60, expiryWarningValue: p.expiryWarningValue ?? null, expiryWarningUnit: p.expiryWarningUnit ?? null,
        images: { create: images.map((img, i) => ({ url: img.url, sortOrder: i })) },
      },
    });
  }

  // ---- Khách hàng ----
  for (const c of t.customers) {
    await prisma.customer.create({
      data: {
        id: c.id, customerCode: c.customerCode, phoneNumber: c.phoneNumber, fullName: c.fullName, email: c.email ?? null,
        dateOfBirth: dateOnly(c.dateOfBirth), gender: c.gender ?? null, address: c.address ?? null, skinType: c.skinType ?? null, note: c.note ?? null,
        tierId: TIER_ORDER.indexOf(c.tier?.tierCode ?? "BRONZE") + 1, rewardPoints: c.rewardPoints, totalSpent: Number(c.totalSpent), status: c.status,
        ...(joinedDate(c.joinedAt) ? { createdAt: joinedDate(c.joinedAt) } : {}),
      },
    });
  }

  // ---- Nhà cung cấp, lô, phiếu nhập ----
  for (const s of t.suppliers) {
    await prisma.supplier.create({
      data: {
        id: s.id, supplierCode: s.supplierCode, supplierName: s.supplierName, taxCode: s.taxCode ?? null, phoneNumber: s.phoneNumber, email: s.email ?? null,
        address: s.address, contactPerson: s.contactPerson ?? null, note: s.note ?? null, status: s.status, createdAt: ts(s.createdAt)!,
      },
    });
  }
  for (const b of t.batches) {
    await prisma.batch.create({
      data: {
        id: b.id, productId: b.productId, lotCode: b.lotCode, mfgDate: dateOnly(b.mfgDate), expDate: dateOnly(b.expDate)!, costPrice: b.costPrice,
        onHandQty: b.onHandQty, blockedQty: b.blockedQty, createdAt: ts(b.createdAt)!,
        // Dữ liệu cũ chưa tách vị trí: coi cả lô đang ở kho (như mock FE mới).
        warehouseQuantity: b.warehouseQty ?? b.onHandQty,
      },
    });
  }
  for (const o of t.purchaseOrders) {
    await prisma.purchaseOrder.create({
      data: {
        id: o.id, poCode: o.poCode, supplierId: o.supplierId, supplierInvoiceNo: o.supplierInvoiceNo ?? null, totalAmount: o.totalAmount, status: o.status,
        note: o.note ?? null, createdBy: o.createdBy, createdAt: ts(o.createdAt)!, confirmedAt: ts(o.confirmedAt),
        details: {
          create: o.lines.map((l: AnyRec) => ({
            id: l.id, productId: l.productId, lotCode: l.lotCode, mfgDate: dateOnly(l.mfgDate), expDate: dateOnly(l.expDate)!, quantity: l.quantity,
            unitCost: l.unitCost, lineTotal: l.lineTotal, batchId: l.batchId ?? null,
          })),
        },
      },
    });
  }

  // ---- Kiểm kho, xuất kho, thẻ kho ----
  for (const c of t.inventoryChecks) {
    await prisma.inventoryCheck.create({
      data: {
        id: c.id, checkCode: c.checkCode, recordType: c.recordType ?? "CHECK", checkType: c.checkType, scopeNote: c.scopeNote ?? null, scheduledAt: ts(c.scheduledAt), assignedToId: c.assignedTo ?? null,
        status: c.status, snapshotAt: ts(c.snapshotAt)!, createdAt: ts(c.snapshotAt)!, createdBy: c.createdBy, submittedAt: ts(c.submittedAt), approvedBy: c.approvedBy ?? null,
        approvedAt: ts(c.approvedAt), rejectReason: c.rejectReason ?? null,
        details: {
          create: c.lines.map((l: AnyRec) => ({
            id: l.id, batchId: l.batchId, productId: l.productId, snapshotQty: l.snapshotQty, countedQty: l.countedQty, differenceQty: l.differenceQty, note: l.note ?? null,
          })),
        },
      },
    });
  }
  for (const b of t.batches.filter((x: AnyRec) => x.lockedByCheckId)) {
    await prisma.batch.update({ where: { id: b.id }, data: { lockedByCheckId: b.lockedByCheckId } });
  }
  for (const d of t.disposals) {
    await prisma.disposalRequest.create({
      data: {
        id: d.id, disposalCode: d.disposalCode, issueType: d.issueType, reasonCode: d.reasonCode, status: d.status, reason: d.reason, requestedBy: d.requestedBy,
        createdAt: ts(d.createdAt)!, approvedBy: d.approvedBy ?? null, approvedAt: ts(d.approvedAt), rejectReason: d.rejectReason ?? null,
        discontinueProducts: { create: (d.discontinueProductIds ?? []).map((productId: number) => ({ productId })) },
        details: {
          create: d.lines.map((l: AnyRec) => ({
            id: l.id, batchId: l.batchId, quantity: l.quantity, blockedAddedQty: l.blockedAddedQty ?? 0, unitCost: l.unitCost ?? null, itemReason: l.itemReason ?? null,
          })),
        },
      },
    });
  }
  await prisma.stockMovement.createMany({
    data: t.stockMovements.map((m: AnyRec) => ({
      id: m.id, batchId: m.batchId, referenceType: m.referenceType, referenceId: BigInt(m.referenceId), quantityChange: m.quantityChange,
      balanceAfter: m.balanceAfter, reason: m.reason ?? null, createdBy: m.createdBy ?? null, createdAt: ts(m.createdAt)!,
    })),
  });

  // ---- Khuyến mãi ----
  for (const p of t.promotions) {
    await prisma.promotion.create({
      data: {
        id: p.id, promotionName: p.promotionName, description: p.description ?? null, promotionType: p.promotionType, status: p.status,
        voucherCode: p.voucherCode ?? null, customerId: p.customerId ?? null, applyScope: p.applyScope ?? null, discountType: p.discountType ?? null,
        discountValue: p.discountValue ?? null, maxDiscountAmount: p.maxDiscountAmount ?? null, fixedPrice: p.fixedPrice ?? null, comboPrice: p.comboPrice ?? null,
        buyQuantity: p.buyQuantity ?? null, isRepeatable: Boolean(p.isRepeatable), minOrderValue: p.minOrderValue ?? 0, minTierId: p.minTierId ?? null,
        startAt: ts(p.startAt)!, endAt: ts(p.endAt)!, dailyStartTime: hhmm(p.dailyStartTime), dailyEndTime: hhmm(p.dailyEndTime), weekdays: p.weekdays ?? null,
        maxQuantity: p.maxQuantity ?? null, usageLimit: p.usageLimit ?? null, limitPerCustomer: p.limitPerCustomer ?? null, createdBy: p.createdBy || 1,
        createdAt: ts(p.createdAt) ?? new Date(),
        items: { create: p.items.map((i: AnyRec) => ({ productId: i.productId, role: i.role, quantity: i.quantity })) },
        brands: { create: p.brandIds.map((id: number) => ({ brandId: id })) },
        categories: { create: p.categoryIds.map((id: number) => ({ categoryId: id })) },
        steps: { create: p.steps.map((s: AnyRec) => ({ minOrderValue: s.minOrderValue, discountType: s.discountType, discountValue: s.discountValue, maxDiscountAmount: s.maxDiscountAmount ?? null })) },
      },
    });
  }

  // ---- Ca, đơn, phiếu trả ----
  for (const s of t.shifts) {
    await prisma.cashierShift.create({
      data: {
        id: s.shiftId, shiftCode: s.shiftCode, cashierId: s.cashierId, openedAt: ts(s.openedAt)!, openingCash: s.openingCash, closedAt: ts(s.closedAt),
        expectedCash: s.expectedCash ?? null, actualCash: s.actualCash ?? null, differenceAmount: s.differenceAmount ?? null, note: s.note ?? null,
        status: s.status, handoverConfirmedBy: s.handoverConfirmedBy ?? null, closedBy: s.status === "CLOSED" ? s.cashierId : null,
      },
    });
  }
  for (const o of t.orders) {
    await prisma.order.create({
      data: {
        id: o.id, orderCode: o.orderCode, shiftId: o.shiftId, cashierId: o.cashierId, customerId: o.customerId ?? null, policyId: o.policyId,
        orderPromotionId: o.orderPromotionId ?? null, subtotalAmount: o.subtotalAmount, lineDiscountAmount: o.lineDiscountAmount,
        tierDiscountAmount: o.tierDiscountAmount, orderDiscountAmount: o.orderDiscountAmount, pointsUsed: o.pointsUsed, pointsDiscountAmount: o.pointsDiscountAmount,
        discountAmount: o.discountAmount, taxAmount: o.taxAmount, totalAmount: o.totalAmount, exchangeCreditAmount: o.exchangeCreditAmount,
        paymentMethod: o.paymentMethod ?? null, amountReceived: o.amountReceived ?? null, changeDue: o.changeDue ?? null, status: o.status,
        createdAt: ts(o.createdAt)!, completedAt: ts(o.completedAt), draftCart: o.draftCart ?? Prisma.DbNull,
        orderDetails: {
          create: o.lines.map((l: AnyRec) => ({
            id: l.id, productId: l.productId, batchId: l.batchId, quantity: l.quantity, unitPrice: l.unitPrice, costPrice: l.costPrice, taxRate: l.taxRate,
            taxAmount: l.taxAmount, lineType: l.lineType, linePromotionId: l.linePromotionId ?? null, promoGroupNo: l.promoGroupNo ?? null,
            lineDiscount: l.lineDiscount, tierDiscount: l.tierDiscount, orderDiscount: l.orderDiscount, pointsDiscount: l.pointsDiscount, lineTotal: l.lineTotal,
          })),
        },
      },
    });
  }
  for (const r of t.returns) {
    await prisma.returnOrder.create({
      data: {
        id: r.id, returnCode: r.returnCode, originalOrderId: r.originalOrderId, shiftId: r.shiftId, processedBy: r.processedBy, policyId: 1,
        returnReason: r.returnReason, returnNote: r.returnNote ?? null, totalRefundAmount: r.totalRefundAmount, refundMethod: r.refundMethod,
        pointsRevoked: r.pointsRevoked, status: r.status, createdAt: ts(r.createdAt)!, exchangeCreditAmount: r.refundMethod === "EXCHANGE" ? r.totalRefundAmount : 0,
        details: {
          create: r.lines.map((l: AnyRec) => ({
            id: l.id, orderDetailId: BigInt(l.orderDetailId), batchId: l.batchId, quantity: l.quantity, lineKind: l.lineKind, refundAmount: l.refundAmount,
            unitCost: l.unitCost, itemCondition: l.itemCondition,
          })),
        },
      },
    });
  }
  for (const o of t.orders.filter((x: AnyRec) => x.exchangeReturnId)) {
    await prisma.order.update({ where: { id: o.id }, data: { exchangeReturnId: o.exchangeReturnId } });
  }

  // ---- Lịch sử điểm (lưu trong hồ sơ khách của mock) ----
  const orderIdByCode = new Map<string, number>(t.orders.map((o: AnyRec) => [o.orderCode, o.id]));
  const returnIdByCode = new Map<string, number>(t.returns.map((r: AnyRec) => [r.returnCode, r.id]));
  for (const c of t.customers) {
    const histories = [...(c.pointHistories ?? [])].reverse(); // mock lưu mới nhất trước
    for (const h of histories) {
      await prisma.pointHistory.create({
        data: {
          customerId: c.id, orderId: h.orderId ? orderIdByCode.get(h.orderId) ?? null : null, returnId: h.returnId ? returnIdByCode.get(h.returnId) ?? null : null,
          actionType: h.actionType, pointsChanged: h.pointsChanged, balanceAfter: h.balanceAfter, createdAt: ts(h.createdAt) ?? new Date(),
        },
      });
    }
  }

  // ---- Nhật ký ----
  await prisma.auditLog.createMany({
    data: t.auditLogs.map((l: AnyRec) => {
      const numeric = l.entityId !== null && /^\d+$/.test(String(l.entityId));
      const details = l.details ?? null;
      const stored = !numeric && l.entityId ? { ...(details ?? {}), ref: String(l.entityId) } : details;
      return {
        id: l.id, userId: l.userId ?? null, action: l.action, module: l.module, entityType: l.entityType ?? null,
        entityId: numeric ? BigInt(l.entityId) : null, ipAddress: l.ipAddress ?? null, details: stored ? JSON.stringify(stored) : null, createdAt: ts(l.createdAt)!,
      };
    }),
  });

  await resetSequences();
  console.log(`Seed xong (dời ngày ${days >= 0 ? "+" : ""}${days} ngày so với lúc xuất dữ liệu). Tài khoản mẫu: admin, manager01, cashier01, inventory01, newstaff (đổi mật khẩu lần đầu), trang.bui (bị khóa).`);
  if (!process.env.SEED_COMMON_PASSWORD) console.log(`Mật khẩu chung: ${raw.seedPassword} (đặt SEED_COMMON_PASSWORD để đổi).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
