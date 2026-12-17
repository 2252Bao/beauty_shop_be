import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, ok, pageArgs, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { compactDayVN, dateOnly, isoVN } from "../core/time";
import type { PermissionCode } from "../domain/permissions";
import { activeCheckIds, applyStockChange, nextDailyCode, type Tx } from "./stock-lib";

/**
 * Kiểm kê theo lịch (khớp mocks/handlers/inventory-checks.ts của FE):
 * quản lý lên LỊCH (recordType SCHEDULE, chưa chụp tồn, chưa khóa) → nhân viên được giao BẮT ĐẦU, sinh PHIẾU
 * (recordType CHECK, nối scheduleId) chụp tồn và khóa đúng vị trí → nhập số đếm → HOÀN TẤT tự điều chỉnh tồn.
 * Kiểm kho: theo lô, tồn trong kho, khóa `lockedByCheckId`. Kiểm kệ: theo sản phẩm, tồn trên kệ,
 * khóa `displayLockedByCheckId`, chênh lệch phải chia vào lô (INVENTORY_CHECK_VERIFIED_LOTS).
 * Luồng duyệt/từ chối cũ (WAITING_APPROVAL) vẫn giữ để đọc dữ liệu cũ.
 */

const lotSchema = z.object({ batchId: z.number().int().positive(), quantityChange: z.number().int() });
const createSchema = z.object({
  checkType: z.enum(["WAREHOUSE", "DISPLAY"], { error: "Vui lòng chọn loại kiểm kê" }).default("WAREHOUSE"),
  scheduledAt: z.string().trim().min(1, "Vui lòng chọn thời gian dự kiến kiểm kê"),
  assignedTo: z.number({ error: "Vui lòng chọn nhân viên kiểm kê" }).int().positive("Vui lòng chọn nhân viên kiểm kê"),
  scopeNote: z.string().trim().max(255, "Ghi chú phạm vi tối đa 255 ký tự").optional(),
  batchIds: z.array(z.number().int().positive()).default([]),
  productIds: z.array(z.number().int().positive()).default([]),
});
const countsSchema = z.object({
  lines: z.array(z.object({
    lineId: z.number().int().positive(),
    countedQty: z.number({ error: "Số đếm phải là số" }).int("Số đếm phải là số nguyên").min(0, "Số đếm không được âm").nullable(),
    note: z.string().trim().max(255).optional(),
    verifiedLots: z.array(lotSchema).optional(),
  })),
});
const verifySchema = z.object({ lines: z.array(z.object({ lineId: z.number().int(), lots: z.array(lotSchema) })) });
const rejectSchema = z.object({ reason: z.string().trim().min(1, "Vui lòng nhập lý do từ chối") });
const cancelSchema = z.object({ reason: z.string().trim().min(1, "Vui lòng nhập lý do hủy") });
const optionalReasonSchema = z.object({ reason: z.string().trim().max(2000).optional() });

export const checkInclude = {
  creator: { select: { fullName: true } },
  approver: { select: { fullName: true } },
  assignee: { select: { fullName: true } },
  schedule: { select: { checkCode: true } },
  checks: { select: { id: true, status: true }, orderBy: { id: "asc" } },
  scopes: { select: { batchId: true, productId: true }, orderBy: { id: "asc" } },
  details: {
    include: {
      batch: { include: { product: true } },
      product: true,
      verifiedLots: { include: { batch: { select: { lotCode: true } } }, orderBy: { id: "asc" } },
    },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.InventoryCheckInclude;
type CheckRow = Prisma.InventoryCheckGetPayload<{ include: typeof checkInclude }>;
type Lot = z.infer<typeof lotSchema>;

/** Chuỗi thời gian không kèm múi giờ thì hiểu là giờ Việt Nam. */
function parseLocalDateTime(s: string): Date {
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const value = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s;
  const d = new Date(hasZone ? value : `${value}${value.length === 16 ? ":00" : ""}+07:00`);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, "COMMON_VALIDATION_FAILED", "Thời gian dự kiến kiểm kê không hợp lệ");
  return d;
}

/** `InventoryCheckDetail` của FE. Dòng kiểm kệ (theo sản phẩm) có batchId = 0, lotCode/expDate rỗng như mock. */
export function toCheck(c: CheckRow) {
  const lines = c.details.map((d) => {
    const product = d.batch?.product ?? d.product;
    return {
      id: d.id,
      batchId: d.batchId ?? 0,
      productId: d.productId ?? d.batch?.productId ?? 0,
      sku: product?.sku ?? "",
      productName: product?.productName ?? "",
      lotCode: d.batch?.lotCode ?? "",
      expDate: dateOnly(d.batch?.expDate) ?? "",
      snapshotQty: d.snapshotQty,
      countedQty: d.countedQty,
      differenceQty: d.differenceQty,
      note: d.note,
      ...(d.verifiedLots.length
        ? { verifiedLots: d.verifiedLots.map((v) => ({ batchId: v.batchId, lotCode: v.batch.lotCode, quantityChange: v.quantityChange })) }
        : {}),
    };
  });
  // Phạm vi: lấy từ bảng phạm vi; phiếu cũ không có phạm vi thì suy ra từ các dòng.
  const scopeBatchIds = c.scopes.flatMap((s) => (s.batchId ? [s.batchId] : []));
  const scopeProductIds = c.scopes.flatMap((s) => (s.productId ? [s.productId] : []));
  const batchIds = c.scopes.length ? scopeBatchIds : lines.flatMap((l) => (l.batchId ? [l.batchId] : []));
  const productIds = c.scopes.length ? scopeProductIds : lines.flatMap((l) => (!l.batchId && l.productId ? [l.productId] : []));
  const counted = lines.filter((l) => l.differenceQty !== null);
  const isSchedule = c.recordType === "SCHEDULE";
  return {
    id: c.id,
    checkCode: c.checkCode,
    recordType: c.recordType as "SCHEDULE" | "CHECK",
    scheduleId: c.scheduleId,
    scheduleCode: c.schedule?.checkCode ?? null,
    linkedCheckId: isSchedule ? c.checks.filter((x) => x.status !== "CANCELLED").slice(-1)[0]?.id ?? null : null,
    batchIds,
    productIds,
    checkType: c.checkType as "WAREHOUSE" | "DISPLAY",
    scheduledAt: isoVN(c.scheduledAt),
    assignedTo: c.assignedToId,
    assignedToName: c.assignee?.fullName ?? null,
    scopeNote: c.scopeNote,
    status: c.status,
    // Lịch chưa chụp tồn: dùng thời điểm tạo để FE vẫn có giá trị hiển thị/sắp xếp.
    snapshotAt: isoVN(c.snapshotAt ?? c.createdAt),
    createdBy: c.createdBy,
    createdByName: c.creator.fullName,
    submittedAt: isoVN(c.submittedAt),
    approvedBy: c.approvedBy,
    approvedByName: c.approver?.fullName ?? null,
    approvedAt: isoVN(c.approvedAt),
    rejectReason: c.rejectReason,
    cancelReason: c.cancelReason,
    lineCount: lines.length || (isSchedule ? (c.checkType === "DISPLAY" ? productIds.length : batchIds.length) : 0),
    differenceLineCount: counted.filter((l) => l.differenceQty !== 0).length,
    totalDifference: counted.reduce((n, l) => n + (l.differenceQty ?? 0), 0),
    lines,
  };
}
const toHeader = (c: CheckRow) => {
  const { lines: _lines, ...header } = toCheck(c);
  return header;
};

async function findCheck(id: string, db: Tx | typeof prisma = prisma): Promise<CheckRow> {
  const numeric = /^\d+$/.test(id) ? Number(id) : -1;
  const found = await db.inventoryCheck.findFirst({ where: { OR: [{ id: numeric }, { checkCode: id }] }, include: checkInclude });
  if (!found) throw notFound("STK_CHECK_NOT_FOUND", "Không tìm thấy phiếu kiểm kho");
  return found;
}
const reload = async (id: number) => toCheck(await findCheck(String(id)));

const canManage = (permissions: PermissionCode[]) => permissions.includes("STOCK_ADJUST_APPROVE");

function assertStatus(check: { status: string }, allowed: string[], code: string, message: string) {
  if (!allowed.includes(check.status)) throw new HttpError(409, code, message);
}
function assertAssigned(check: { assignedToId: number | null }, userId: number) {
  if (check.assignedToId && check.assignedToId !== userId) {
    throw new HttpError(403, "AUTH_FORBIDDEN", "Chỉ nhân viên kho được phân công mới có quyền thực hiện kiểm kê phiếu này");
  }
}
/** Người không có quyền quản lý chỉ xem được lịch/phiếu được giao cho mình. */
function assertCanRead(check: { assignedToId: number | null }, userId: number, permissions: PermissionCode[]) {
  if (!canManage(permissions) && check.assignedToId !== userId) {
    throw new HttpError(403, "AUTH_FORBIDDEN", "Chỉ xem được lịch và phiếu kiểm kê được phân công");
  }
}

async function findAssignee(userId: number) {
  const assignee = await prisma.user.findFirst({
    where: { id: userId, status: "ACTIVE", userRoles: { some: { role: { roleCode: "INVENTORY_STAFF" } } } },
  });
  if (!assignee) throw new HttpError(422, "STK_CHECK_ASSIGNEE_INVALID", "Nhân viên được phân công phải là nhân viên kho đang hoạt động");
  return assignee;
}

/**
 * Kiểm tra phạm vi khi lên/sửa lịch. Kiểm kho: các lô phải tồn tại. Kiểm kệ: mỗi sản phẩm phải có ít nhất một lô;
 * khi tạo lịch kiểm kệ chỉ gửi batchIds thì quy ra sản phẩm của các lô đó (như mock).
 * Trả về danh sách dòng phạm vi để lưu.
 */
async function resolveScope(input: z.infer<typeof createSchema>, allowBatchFallback: boolean) {
  const batchIds = [...new Set(input.batchIds)];
  const productIds = [...new Set(input.productIds)];
  if (input.checkType === "WAREHOUSE") {
    if (!batchIds.length) throw new HttpError(422, "STK_CHECK_SCOPE_REQUIRED", "Chọn ít nhất một lô để kiểm kê trong kho");
    const found = await prisma.batch.findMany({ where: { id: { in: batchIds } }, select: { id: true } });
    if (found.length !== batchIds.length) throw notFound("STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
    return batchIds.map((batchId) => ({ batchId, productId: null }));
  }
  if (!productIds.length && !(allowBatchFallback && batchIds.length)) {
    throw new HttpError(422, "STK_CHECK_SCOPE_REQUIRED", "Chọn ít nhất một sản phẩm để kiểm kê trưng bày");
  }
  let products = productIds;
  if (!products.length) {
    const batches = await prisma.batch.findMany({ where: { id: { in: batchIds } }, select: { id: true, productId: true } });
    if (batches.length !== batchIds.length) throw notFound("STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
    products = [...new Set(batches.map((b) => b.productId))];
  }
  const withBatch = await prisma.batch.groupBy({ by: ["productId"], where: { productId: { in: products } } });
  if (withBatch.length !== products.length) {
    throw new HttpError(422, "STK_CHECK_PRODUCT_NO_BATCH", "Sản phẩm kiểm kê trưng bày phải có ít nhất một lô hàng");
  }
  return products.map((productId) => ({ batchId: null, productId }));
}

async function saveCounts(tx: Tx, check: CheckRow, lines: z.infer<typeof countsSchema>["lines"], strict: boolean) {
  for (const entry of lines) {
    const line = check.details.find((l) => l.id === entry.lineId);
    if (!line) {
      if (strict) throw notFound("STK_CHECK_LINE_NOT_FOUND", `Không tìm thấy dòng kiểm kê ${entry.lineId}`);
      continue;
    }
    await tx.inventoryCheckDetail.update({ where: { id: line.id }, data: { countedQty: entry.countedQty, note: entry.note || null } });
  }
}

/** Gỡ mọi khóa (kho và kệ) của phiếu. */
async function unlockBatches(tx: Tx, checkId: number) {
  await tx.batch.updateMany({ where: { lockedByCheckId: checkId }, data: { lockedByCheckId: null } });
  await tx.batch.updateMany({ where: { displayLockedByCheckId: checkId }, data: { displayLockedByCheckId: null } });
}

/**
 * Kiểm phân bổ chênh lệch kiểm kệ của một dòng: tổng = chênh lệch, mỗi lô một lần, đúng sản phẩm,
 * tồn kệ của lô sau điều chỉnh không âm. Ghi lại vào INVENTORY_CHECK_VERIFIED_LOTS (bỏ dòng = 0).
 */
async function saveVerifiedLots(
  tx: Tx, line: { id: number; productId: number | null; differenceQty: number }, lots: Lot[], productName: string, mismatchCode: string,
) {
  if (!lots.length || lots.reduce((n, l) => n + l.quantityChange, 0) !== line.differenceQty) {
    throw new HttpError(422, mismatchCode, mismatchCode === "STK_VERIFY_MISMATCH"
      ? `Phân bổ của ${productName} phải bằng chênh lệch ${line.differenceQty}`
      : `Cần xác minh lô cho ${productName}`);
  }
  const seen = new Set<number>();
  for (const lot of lots) {
    const batch = await tx.batch.findUnique({ where: { id: lot.batchId } });
    if (!batch) throw notFound("STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
    const display = batch.onHandQty - batch.warehouseQuantity;
    if (seen.has(batch.id) || batch.productId !== line.productId || display + lot.quantityChange < 0) {
      throw new HttpError(422, "STK_VERIFY_INVALID", `Phân bổ lô của ${productName} không hợp lệ`);
    }
    seen.add(batch.id);
  }
  await tx.inventoryCheckVerifiedLot.deleteMany({ where: { checkDetailId: line.id } });
  const rows = lots.filter((l) => l.quantityChange !== 0);
  if (rows.length) {
    await tx.inventoryCheckVerifiedLot.createMany({
      data: rows.map((l) => ({ checkDetailId: line.id, batchId: l.batchId, quantityChange: l.quantityChange })),
    });
  }
}

/** Điều chỉnh tồn theo phiếu: kiểm kho → tồn trong kho theo từng lô; kiểm kệ → tồn kệ theo các lô đã xác minh. */
async function adjustStock(tx: Tx, check: { id: number; checkCode: string; checkType: string }, userId: number, now: Date, label: string) {
  const lines = await tx.inventoryCheckDetail.findMany({ where: { checkId: check.id }, include: { verifiedLots: true }, orderBy: { id: "asc" } });
  for (const line of lines) {
    if (!line.differenceQty) continue;
    if (check.checkType === "DISPLAY") {
      for (const lot of line.verifiedLots) {
        await applyStockChange(tx, {
          batchId: lot.batchId, change: lot.quantityChange, location: "DISPLAY", referenceType: "CHECK_ADJUST", referenceId: check.id,
          reason: `Kiểm kê trưng bày ${check.checkCode}${line.note ? `: ${line.note}` : ""}`, userId, createdAt: now,
        });
      }
    } else if (line.batchId) {
      // Không chỉ định vị trí = tại kho (stock-lib): chỉ đổi tồn trong kho của lô.
      await applyStockChange(tx, {
        batchId: line.batchId, change: line.differenceQty, referenceType: "CHECK_ADJUST", referenceId: check.id,
        reason: `Điều chỉnh theo ${label} ${check.checkCode}${line.note ? `: ${line.note}` : ""}`, userId, createdAt: now,
      });
    }
  }
}

export const inventoryCheckRoutes: Route[] = [
  {
    method: "GET",
    path: "/inventory-checks/assignees",
    permission: ["STOCK_ADJUST_APPROVE", "STOCK_CHECK_VIEW"],
    handler: async () => {
      const users = await prisma.user.findMany({
        where: { status: "ACTIVE", userRoles: { some: { role: { roleCode: "INVENTORY_STAFF" } } } },
        orderBy: { id: "asc" },
      });
      return ok(users.map((u) => ({ id: u.id, employeeCode: u.employeeCode, fullName: u.fullName, username: u.username })),
        "Lấy danh sách nhân viên kho thành công");
    },
  },
  {
    method: "GET",
    path: "/inventory-checks",
    permission: "STOCK_CHECK_VIEW",
    handler: async ({ query, user, permissions }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const checkType = filterOf(query, "checkType");
      const recordType = filterOf(query, "recordType");
      const where: Prisma.InventoryCheckWhereInput = {
        ...(kw ? {
          OR: [
            { checkCode: { contains: kw, mode: "insensitive" } },
            { scopeNote: { contains: kw, mode: "insensitive" } },
            { assignee: { fullName: { contains: kw, mode: "insensitive" } } },
          ],
        } : {}),
        ...(status ? { status } : {}),
        ...(checkType ? { checkType } : {}),
        ...(recordType ? { recordType } : {}),
        ...(canManage(permissions) ? {} : { assignedToId: user.id }),
      };
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.inventoryCheck.findMany({ where, include: checkInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }),
        prisma.inventoryCheck.count({ where }),
      ]);
      return ok({ items: rows.map(toHeader), page, pageSize, totalItems }, "Lấy danh sách phiếu kiểm kho thành công");
    },
  },
  {
    method: "GET",
    path: "/inventory-checks/:id",
    permission: "STOCK_CHECK_VIEW",
    handler: async ({ params, user, permissions }) => {
      const check = await findCheck(params.id);
      assertCanRead(check, user.id, permissions);
      return ok(toCheck(check), "Lấy chi tiết kiểm kê thành công");
    },
  },
  {
    method: "GET",
    path: "/inventory-checks/:id/history",
    permission: "STOCK_CHECK_VIEW",
    handler: async ({ params, user, permissions }) => {
      const schedule = await findCheck(params.id);
      assertCanRead(schedule, user.id, permissions);
      if (schedule.recordType !== "SCHEDULE") throw new HttpError(422, "STK_SCHEDULE_REQUIRED", "Cần chọn lịch kiểm kê");
      const rows = await prisma.inventoryCheck.findMany({ where: { scheduleId: schedule.id }, include: checkInclude, orderBy: { id: "asc" } });
      return ok(rows.map(toHeader), "Lấy các phiếu của lịch kiểm kê thành công");
    },
  },
  {
    // Quản lý chỉ lên lịch + phân công; chưa chụp tồn, chưa khóa lô.
    method: "POST",
    path: "/inventory-checks",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ body, now, user }) => {
      const input = parseBody(createSchema, body);
      const assignee = await findAssignee(input.assignedTo);
      const scheduledAt = parseLocalDateTime(input.scheduledAt);
      const scopes = await resolveScope(input, true);
      const checkCode = await nextDailyCode("SCH", compactDayVN(now), 2, async (head) =>
        (await prisma.inventoryCheck.findMany({ where: { checkCode: { startsWith: head } }, select: { checkCode: true } })).map((c) => c.checkCode));
      const check = await prisma.inventoryCheck.create({
        data: {
          checkCode, recordType: "SCHEDULE", checkType: input.checkType, scheduledAt, assignedToId: assignee.id,
          scopeNote: input.scopeNote || null, status: "SCHEDULED", snapshotAt: null, createdBy: user.id, createdAt: now,
          scopes: { create: scopes },
        },
      });
      return ok(await reload(check.id), "Đã lên lịch kiểm kê và phân công nhân viên kho", 201);
    },
  },
  {
    // Sửa lịch: chỉ khi lịch còn chờ và chưa có phiếu (trừ phiếu đã hủy).
    method: "PUT",
    path: "/inventory-checks/:id",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ params, body }) => {
      const schedule = await findCheck(params.id);
      if (schedule.recordType !== "SCHEDULE" || schedule.status !== "SCHEDULED" || schedule.checks.some((c) => c.status !== "CANCELLED")) {
        throw new HttpError(409, "STK_SCHEDULE_USED", "Chỉ sửa được lịch chưa thực hiện");
      }
      const input = parseBody(createSchema, body);
      const assignee = await findAssignee(input.assignedTo);
      const scheduledAt = parseLocalDateTime(input.scheduledAt);
      const scopes = await resolveScope(input, false);
      await prisma.$transaction(async (tx) => {
        await tx.inventoryCheckScope.deleteMany({ where: { checkId: schedule.id } });
        await tx.inventoryCheck.update({
          where: { id: schedule.id },
          data: {
            checkType: input.checkType, scheduledAt, assignedToId: assignee.id, scopeNote: input.scopeNote || null,
            scopes: { create: scopes },
          },
        });
      });
      return ok(await reload(schedule.id), "Đã cập nhật lịch kiểm kê");
    },
  },
  {
    // Nhân viên được giao bắt đầu: tạo phiếu từ lịch, chụp tồn đúng vị trí và khóa vị trí đó.
    method: "POST",
    path: "/inventory-checks/:id/start",
    permission: "STOCK_CHECK_CREATE",
    handler: async ({ params, now, user }) => {
      const schedule = await findCheck(params.id);
      if (schedule.recordType !== "SCHEDULE") throw new HttpError(422, "STK_SCHEDULE_REQUIRED", "Cần chọn lịch kiểm kê");
      assertAssigned(schedule, user.id);
      if (schedule.checks.some((c) => c.status === "IN_PROGRESS")) {
        throw new HttpError(409, "STK_SCHEDULE_USED", "Lịch đã có phiếu kiểm kê chưa hủy");
      }
      assertStatus(schedule, ["SCHEDULED"], "STK_SCHEDULE_UNAVAILABLE", "Lịch kiểm kê không còn chờ thực hiện");
      const isDisplay = schedule.checkType === "DISPLAY";
      const scopeBatchIds = schedule.scopes.flatMap((s) => (s.batchId ? [s.batchId] : []));
      const scopeProductIds = schedule.scopes.flatMap((s) => (s.productId ? [s.productId] : []));
      const checkCode = await nextDailyCode("CHK", compactDayVN(now), 2, async (head) =>
        (await prisma.inventoryCheck.findMany({ where: { checkCode: { startsWith: head } }, select: { checkCode: true } })).map((c) => c.checkCode));

      const id = await prisma.$transaction(async (tx) => {
        // Giữ lịch: chỉ một người/lượt bắt đầu được (đổi trạng thái có điều kiện).
        const claimed = await tx.inventoryCheck.updateMany({ where: { id: schedule.id, status: "SCHEDULED" }, data: { status: "IN_PROGRESS" } });
        if (claimed.count === 0) throw new HttpError(409, "STK_SCHEDULE_UNAVAILABLE", "Lịch kiểm kê không còn chờ thực hiện");

        const scopeBatches = await tx.batch.findMany({
          where: isDisplay ? { productId: { in: scopeProductIds } } : { id: { in: scopeBatchIds } },
          orderBy: [{ productId: "asc" }, { expDate: "asc" }, { id: "asc" }],
        });
        const missingProduct = isDisplay && scopeProductIds.some((pid) => !scopeBatches.some((b) => b.productId === pid));
        if (!scopeBatches.length || missingProduct || (!isDisplay && scopeBatches.length !== scopeBatchIds.length)) {
          throw new HttpError(422, "STK_CHECK_SCOPE_UNAVAILABLE", "Phạm vi kiểm kê không còn lô hợp lệ");
        }

        // Khóa cũ của phiếu đã kết thúc thì gỡ trước khi khóa mới.
        const active = await activeCheckIds(tx);
        for (const b of scopeBatches) {
          const stale: Prisma.BatchUpdateInput = {};
          if (b.lockedByCheckId && !active.has(b.lockedByCheckId)) stale.lockedByCheck = { disconnect: true };
          if (b.displayLockedByCheckId && !active.has(b.displayLockedByCheckId)) stale.displayLockedByCheck = { disconnect: true };
          if (Object.keys(stale).length) await tx.batch.update({ where: { id: b.id }, data: stale });
        }

        const check = await tx.inventoryCheck.create({
          data: {
            checkCode, recordType: "CHECK", scheduleId: schedule.id, checkType: schedule.checkType, scopeNote: schedule.scopeNote,
            scheduledAt: schedule.scheduledAt, assignedToId: schedule.assignedToId, status: "IN_PROGRESS", snapshotAt: now,
            createdBy: user.id, createdAt: now,
            scopes: { create: schedule.scopes.map((s) => ({ batchId: s.batchId, productId: s.productId })) },
          },
        });

        // Khóa có điều kiện để hai phiếu không cùng khóa một vị trí của một lô.
        for (const b of scopeBatches) {
          const locked = isDisplay
            ? await tx.batch.updateMany({ where: { id: b.id, displayLockedByCheckId: null }, data: { displayLockedByCheckId: check.id } })
            : await tx.batch.updateMany({ where: { id: b.id, lockedByCheckId: null }, data: { lockedByCheckId: check.id } });
          if (locked.count === 0) throw new HttpError(409, "STK_BATCH_LOCKED", `Lô ${b.lotCode} đang bị khóa tại vị trí kiểm kê`);
        }

        // Chụp tồn sau khi đã khóa (đọc lại trong giao dịch).
        const fresh = await tx.batch.findMany({ where: { id: { in: scopeBatches.map((b) => b.id) } }, orderBy: [{ productId: "asc" }, { expDate: "asc" }, { id: "asc" }] });
        if (isDisplay) {
          const byProduct = new Map<number, number>();
          for (const b of fresh) byProduct.set(b.productId, (byProduct.get(b.productId) ?? 0) + b.onHandQty - b.warehouseQuantity);
          await tx.inventoryCheckDetail.createMany({
            data: scopeProductIds.map((productId) => ({ checkId: check.id, batchId: null, productId, snapshotQty: byProduct.get(productId) ?? 0 })),
          });
        } else {
          await tx.inventoryCheckDetail.createMany({
            data: fresh.map((b) => ({ checkId: check.id, batchId: b.id, productId: b.productId, snapshotQty: b.warehouseQuantity })),
          });
        }
        return check.id;
      });
      return ok(await reload(id), "Đã tạo phiếu kiểm kê, chụp tồn và khóa lô", 201);
    },
  },
  {
    // Nhân viên kho được phân công lưu nháp số đếm & ghi chú.
    method: "PUT",
    path: "/inventory-checks/:id/counts",
    permission: "STOCK_CHECK_CREATE",
    handler: async ({ params, body, user }) => {
      const input = parseBody(countsSchema, body);
      const check = await findCheck(params.id);
      assertStatus(check, ["IN_PROGRESS"], "STK_CHECK_NOT_IN_PROGRESS", "Phiếu không còn ở trạng thái đang kiểm");
      assertAssigned(check, user.id);
      await prisma.$transaction((tx) => saveCounts(tx, check, input.lines, true));
      return ok(await reload(check.id), "Đã lưu nháp kết quả kiểm đếm");
    },
  },
  {
    // Nhân viên kho hoàn tất: không cần duyệt, tự điều chỉnh tồn nếu có chênh lệch.
    method: "POST",
    path: "/inventory-checks/:id/submit",
    permission: "STOCK_CHECK_CREATE",
    handler: async ({ params, body, now, user }) => {
      const check = await findCheck(params.id);
      assertStatus(check, ["IN_PROGRESS"], "STK_CHECK_NOT_IN_PROGRESS", "Phiếu không còn ở trạng thái đang kiểm");
      assertAssigned(check, user.id);
      const submitted = body !== undefined && body !== null && Object.keys(body as object).length > 0 ? parseBody(countsSchema, body).lines : [];
      const status = await prisma.$transaction(async (tx) => {
        // Khóa trạng thái phiếu để không hoàn tất hai lần.
        const claimed = await tx.inventoryCheck.updateMany({ where: { id: check.id, status: "IN_PROGRESS" }, data: { submittedAt: now } });
        if (claimed.count === 0) throw new HttpError(409, "STK_CHECK_NOT_IN_PROGRESS", "Phiếu không còn ở trạng thái đang kiểm");
        await saveCounts(tx, check, submitted, false);
        const lines = await tx.inventoryCheckDetail.findMany({ where: { checkId: check.id }, orderBy: { id: "asc" } });
        const missing = lines.filter((l) => l.countedQty === null);
        if (missing.length > 0) {
          throw new HttpError(422, "STK_CHECK_INCOMPLETE", `Còn ${missing.length} dòng chưa nhập số đếm (ô trống không được hiểu là 0)`);
        }
        for (const l of lines) {
          await tx.inventoryCheckDetail.update({ where: { id: l.id }, data: { differenceQty: (l.countedQty as number) - l.snapshotQty } });
        }
        const diffLines = lines.filter((l) => (l.countedQty as number) !== l.snapshotQty);
        const finishSchedule = () => check.scheduleId
          ? tx.inventoryCheck.update({ where: { id: check.scheduleId }, data: { status: "COMPLETED" } })
          : Promise.resolve(null);

        if (!diffLines.length) {
          await unlockBatches(tx, check.id);
          await tx.inventoryCheck.update({ where: { id: check.id }, data: { status: "NO_DIFFERENCE" } });
          await finishSchedule();
          return "NO_DIFFERENCE";
        }
        if (check.checkType === "DISPLAY") {
          for (const l of diffLines) {
            const detail = check.details.find((d) => d.id === l.id);
            const lots = submitted.find((s) => s.lineId === l.id)?.verifiedLots ?? [];
            await saveVerifiedLots(tx, { id: l.id, productId: l.productId, differenceQty: (l.countedQty as number) - l.snapshotQty },
              lots, detail?.product?.productName ?? `#${l.productId}`, "STK_VERIFY_REQUIRED");
          }
        }
        await unlockBatches(tx, check.id);
        await adjustStock(tx, check, user.id, now, "phiếu kiểm kê");
        await tx.inventoryCheck.update({
          where: { id: check.id },
          data: check.checkType === "DISPLAY"
            ? { status: "COMPLETED" }
            : { status: "COMPLETED", approvedBy: user.id, approvedAt: now },
        });
        await finishSchedule();
        return "COMPLETED";
      });
      return ok(await reload(check.id), status === "NO_DIFFERENCE"
        ? "Không có chênh lệch, phiếu kiểm kê đã hoàn tất"
        : check.checkType === "DISPLAY" ? "Đã hoàn tất kiểm kê trưng bày và điều chỉnh tồn" : "Đã hoàn tất kiểm kê và tự động điều chỉnh tồn kho");
    },
  },
  {
    // Luồng cũ: quản lý xác minh phân bổ lô cho phiếu kiểm kệ đang chờ duyệt.
    method: "PUT",
    path: "/inventory-checks/:id/verify-lots",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ params, body }) => {
      const input = parseBody(verifySchema, body);
      const check = await findCheck(params.id);
      assertStatus(check, ["WAITING_APPROVAL"], "STK_CHECK_NOT_WAITING", "Phiếu không chờ duyệt");
      if (check.checkType !== "DISPLAY") throw new HttpError(422, "STK_CHECK_TYPE_INVALID", "Chỉ xác minh lô cho kiểm kê trưng bày");
      await prisma.$transaction(async (tx) => {
        for (const line of check.details) {
          if (!line.differenceQty) continue;
          const lots = input.lines.find((e) => e.lineId === line.id)?.lots ?? [];
          await saveVerifiedLots(tx, { id: line.id, productId: line.productId, differenceQty: line.differenceQty },
            lots, line.product?.productName ?? `#${line.productId}`, "STK_VERIFY_MISMATCH");
        }
      });
      return ok(await reload(check.id), "Đã xác minh phân bổ lô");
    },
  },
  {
    // Hủy lịch (quản lý, lịch chưa có phiếu) hoặc hủy phiếu đang kiểm (nhân viên được giao, cần lý do; mở khóa, lịch về chờ).
    method: "POST",
    path: "/inventory-checks/:id/cancel",
    permission: ["STOCK_ADJUST_APPROVE", "STOCK_CHECK_CREATE"],
    handler: async ({ params, body, user, permissions }) => {
      const check = await findCheck(params.id);
      const isSchedule = check.recordType === "SCHEDULE";
      assertStatus(check, isSchedule ? ["SCHEDULED"] : ["IN_PROGRESS"], "STK_CHECK_NOT_IN_PROGRESS",
        "Chỉ hủy được lịch chưa thực hiện hoặc phiếu đang kiểm");
      if (isSchedule) {
        if (!canManage(permissions)) throw new HttpError(403, "AUTH_FORBIDDEN", "Chỉ quản lý được hủy lịch");
        if (check.checks.some((c) => c.status !== "CANCELLED")) throw new HttpError(409, "STK_SCHEDULE_USED", "Lịch đang có phiếu kiểm kê");
        const reason = body ? parseBody(optionalReasonSchema, body).reason : undefined;
        const done = await prisma.inventoryCheck.updateMany({
          where: { id: check.id, status: "SCHEDULED" }, data: { status: "CANCELLED", cancelReason: reason || null },
        });
        if (done.count === 0) throw new HttpError(409, "STK_CHECK_NOT_IN_PROGRESS", "Chỉ hủy được lịch chưa thực hiện");
        return ok(await reload(check.id), "Đã hủy lịch kiểm kê");
      }
      assertAssigned(check, user.id);
      const reason = parseBody(cancelSchema, body ?? {}).reason;
      await prisma.$transaction(async (tx) => {
        const done = await tx.inventoryCheck.updateMany({
          where: { id: check.id, status: "IN_PROGRESS" }, data: { status: "CANCELLED", cancelReason: reason },
        });
        if (done.count === 0) throw new HttpError(409, "STK_CHECK_NOT_IN_PROGRESS", "Chỉ hủy được phiếu đang kiểm");
        await unlockBatches(tx, check.id);
        if (check.scheduleId) {
          await tx.inventoryCheck.updateMany({ where: { id: check.scheduleId, status: "IN_PROGRESS" }, data: { status: "SCHEDULED" } });
        }
      });
      return ok(await reload(check.id), "Đã hủy phiếu kiểm kê, các lô được mở khóa");
    },
  },
  {
    // Luồng cũ: duyệt phiếu chờ duyệt. Kiểm kệ cần đã xác minh lô.
    method: "POST",
    path: "/inventory-checks/:id/approve",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ params, now, user }) => {
      const check = await findCheck(params.id);
      assertStatus(check, ["WAITING_APPROVAL"], "STK_CHECK_NOT_WAITING", "Phiếu không ở trạng thái chờ duyệt");
      if (check.checkType === "DISPLAY") {
        for (const line of check.details) {
          if (line.differenceQty && line.verifiedLots.reduce((n, v) => n + v.quantityChange, 0) !== line.differenceQty) {
            throw new HttpError(422, "STK_VERIFY_REQUIRED", `Cần xác minh lô cho ${line.product?.productName ?? `#${line.productId}`} trước khi duyệt`);
          }
        }
      }
      await prisma.$transaction(async (tx) => {
        const done = await tx.inventoryCheck.updateMany({
          where: { id: check.id, status: "WAITING_APPROVAL" }, data: { status: "APPROVED", approvedBy: user.id, approvedAt: now },
        });
        if (done.count === 0) throw new HttpError(409, "STK_CHECK_NOT_WAITING", "Phiếu không ở trạng thái chờ duyệt");
        await adjustStock(tx, check, user.id, now, "phiếu kiểm kho");
        await unlockBatches(tx, check.id);
      });
      return ok(await reload(check.id), "Đã duyệt điều chỉnh tồn kho");
    },
  },
  {
    method: "POST",
    path: "/inventory-checks/:id/reject",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ params, body, now, user }) => {
      const input = parseBody(rejectSchema, body);
      const check = await findCheck(params.id);
      assertStatus(check, ["WAITING_APPROVAL"], "STK_CHECK_NOT_WAITING", "Phiếu không ở trạng thái chờ duyệt");
      await prisma.$transaction(async (tx) => {
        const done = await tx.inventoryCheck.updateMany({
          where: { id: check.id, status: "WAITING_APPROVAL" },
          data: { status: "REJECTED", rejectReason: input.reason, approvedBy: user.id, approvedAt: now },
        });
        if (done.count === 0) throw new HttpError(409, "STK_CHECK_NOT_WAITING", "Phiếu không ở trạng thái chờ duyệt");
        await unlockBatches(tx, check.id);
      });
      return ok(await reload(check.id), "Đã từ chối phiếu kiểm kho");
    },
  },
];
