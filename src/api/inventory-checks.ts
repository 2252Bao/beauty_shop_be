import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, ok, pageArgs, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { compactDayVN, dateOnly, isoVN } from "../core/time";
import { applyStockChange, nextDailyCode, type Tx } from "./stock-lib";

const createSchema = z.object({
  checkType: z.enum(["WAREHOUSE", "DISPLAY"], { error: "Vui lòng chọn loại kiểm kê" }).default("WAREHOUSE"),
  scheduledAt: z.string().trim().min(1, "Vui lòng chọn thời gian dự kiến kiểm kê"),
  assignedTo: z.number({ error: "Vui lòng chọn nhân viên kiểm kê" }).int().positive("Vui lòng chọn nhân viên kiểm kê"),
  scopeNote: z.string().trim().max(255, "Ghi chú phạm vi tối đa 255 ký tự").optional(),
  batchIds: z.array(z.number().int().positive()).min(1, "Chọn ít nhất một lô để kiểm kê"),
});
const countsSchema = z.object({
  lines: z.array(z.object({
    lineId: z.number().int().positive(),
    countedQty: z.number({ error: "Số đếm phải là số" }).int("Số đếm phải là số nguyên").min(0, "Số đếm không được âm").nullable(),
    note: z.string().trim().max(255).optional(),
  })),
});
const rejectSchema = z.object({ reason: z.string().trim().min(1, "Vui lòng nhập lý do từ chối") });

export const checkInclude = {
  creator: { select: { fullName: true } },
  approver: { select: { fullName: true } },
  assignee: { select: { fullName: true } },
  details: { include: { batch: { include: { product: true } } }, orderBy: { id: "asc" } },
} satisfies Prisma.InventoryCheckInclude;
type CheckRow = Prisma.InventoryCheckGetPayload<{ include: typeof checkInclude }>;

/** Chuỗi thời gian không kèm múi giờ thì hiểu là giờ Việt Nam. */
function parseLocalDateTime(s: string): Date {
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const value = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s;
  const d = new Date(hasZone ? value : `${value}${value.length === 16 ? ":00" : ""}+07:00`);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, "COMMON_VALIDATION_FAILED", "Thời gian dự kiến kiểm kê không hợp lệ");
  return d;
}

/** `InventoryCheckDetail` của FE. */
export function toCheck(c: CheckRow) {
  const lines = c.details.map((d) => ({
    id: d.id,
    batchId: d.batchId as number,
    productId: d.productId ?? d.batch?.productId ?? 0,
    sku: d.batch?.product.sku ?? "",
    productName: d.batch?.product.productName ?? "",
    lotCode: d.batch?.lotCode ?? "",
    expDate: dateOnly(d.batch?.expDate) ?? "",
    snapshotQty: d.snapshotQty,
    countedQty: d.countedQty,
    differenceQty: d.differenceQty,
    note: d.note,
  }));
  const counted = lines.filter((l) => l.differenceQty !== null);
  return {
    id: c.id,
    checkCode: c.checkCode,
    checkType: c.checkType as "WAREHOUSE" | "DISPLAY",
    scheduledAt: isoVN(c.scheduledAt),
    assignedTo: c.assignedToId,
    assignedToName: c.assignee?.fullName ?? null,
    scopeNote: c.scopeNote,
    status: c.status,
    snapshotAt: isoVN(c.snapshotAt),
    createdBy: c.createdBy,
    createdByName: c.creator.fullName,
    submittedAt: isoVN(c.submittedAt),
    approvedBy: c.approvedBy,
    approvedByName: c.approver?.fullName ?? null,
    approvedAt: isoVN(c.approvedAt),
    rejectReason: c.rejectReason,
    lineCount: lines.length,
    differenceLineCount: counted.filter((l) => l.differenceQty !== 0).length,
    totalDifference: counted.reduce((n, l) => n + (l.differenceQty ?? 0), 0),
    lines,
  };
}
const toHeader = (c: CheckRow) => {
  const { lines: _lines, ...header } = toCheck(c);
  return header;
};

async function findCheck(id: string): Promise<CheckRow> {
  const numeric = /^\d+$/.test(id) ? Number(id) : -1;
  const found = await prisma.inventoryCheck.findFirst({ where: { OR: [{ id: numeric }, { checkCode: id }] }, include: checkInclude });
  if (!found) throw notFound("STK_CHECK_NOT_FOUND", "Không tìm thấy phiếu kiểm kho");
  return found;
}
const reload = async (id: number) => toCheck(await findCheck(String(id)));

function assertStatus(check: { status: string }, allowed: string[], code: string, message: string) {
  if (!allowed.includes(check.status)) throw new HttpError(409, code, message);
}
function assertAssigned(check: { assignedToId: number | null }, userId: number) {
  if (check.assignedToId && check.assignedToId !== userId) {
    throw new HttpError(403, "AUTH_FORBIDDEN", "Chỉ nhân viên kho được phân công mới có quyền thực hiện kiểm kê phiếu này");
  }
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

const adjustAll = async (tx: Tx, checkId: number, checkCode: string, userId: number, now: Date, label: string) => {
  const lines = await tx.inventoryCheckDetail.findMany({ where: { checkId }, orderBy: { id: "asc" } });
  for (const line of lines) {
    if (!line.differenceQty || !line.batchId) continue;
    await applyStockChange(tx, {
      batchId: line.batchId, change: line.differenceQty, referenceType: "CHECK_ADJUST", referenceId: checkId,
      reason: `Điều chỉnh theo ${label} ${checkCode}${line.note ? `: ${line.note}` : ""}`, userId, createdAt: now,
    });
  }
};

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
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const where: Prisma.InventoryCheckWhereInput = {
        ...(kw ? {
          OR: [
            { checkCode: { contains: kw, mode: "insensitive" } },
            { scopeNote: { contains: kw, mode: "insensitive" } },
            { assignee: { fullName: { contains: kw, mode: "insensitive" } } },
          ],
        } : {}),
        ...(status ? { status } : {}),
      };
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.inventoryCheck.findMany({ where, include: checkInclude, orderBy: [{ snapshotAt: "desc" }, { id: "desc" }], skip, take }),
        prisma.inventoryCheck.count({ where }),
      ]);
      return ok({ items: rows.map(toHeader), page, pageSize, totalItems }, "Lấy danh sách phiếu kiểm kho thành công");
    },
  },
  {
    method: "GET",
    path: "/inventory-checks/:id",
    permission: "STOCK_CHECK_VIEW",
    handler: async ({ params }) => ok(toCheck(await findCheck(params.id)), "Lấy chi tiết phiếu kiểm kho thành công"),
  },
  {
    // Quản lý lên lịch: chọn loại, thời gian, nhân viên kho, danh sách lô → chụp tồn và khóa lô.
    method: "POST",
    path: "/inventory-checks",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ body, now, user }) => {
      const input = parseBody(createSchema, body);
      const assignee = await prisma.user.findFirst({
        where: { id: input.assignedTo, status: "ACTIVE", userRoles: { some: { role: { roleCode: "INVENTORY_STAFF" } } } },
      });
      if (!assignee) throw new HttpError(422, "STK_CHECK_ASSIGNEE_INVALID", "Nhân viên được phân công phải là nhân viên kho đang hoạt động");
      const scheduledAt = parseLocalDateTime(input.scheduledAt);
      const checkCode = await nextDailyCode("CHK", compactDayVN(now), 2, async (head) =>
        (await prisma.inventoryCheck.findMany({ where: { checkCode: { startsWith: head } }, select: { checkCode: true } })).map((c) => c.checkCode));
      const id = await prisma.$transaction(async (tx) => {
        const check = await tx.inventoryCheck.create({
          data: {
            checkCode, checkType: input.checkType, scheduledAt, assignedToId: assignee.id, scopeNote: input.scopeNote || null,
            status: "IN_PROGRESS", snapshotAt: now, createdBy: user.id,
          },
        });
        for (const batchId of [...new Set(input.batchIds)]) {
          const batch = await tx.batch.findUnique({ where: { id: batchId } });
          if (!batch) throw new HttpError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
          // Khóa có điều kiện để hai phiếu không cùng khóa một lô
          const locked = await tx.batch.updateMany({ where: { id: batchId, lockedByCheckId: null }, data: { lockedByCheckId: check.id } });
          if (locked.count === 0) throw new HttpError(409, "STK_BATCH_LOCKED", `Lô ${batch.lotCode} đang bị khóa bởi một phiếu kiểm kho khác`);
          await tx.inventoryCheckDetail.create({
            data: { checkId: check.id, batchId, productId: batch.productId, snapshotQty: batch.onHandQty },
          });
        }
        return check.id;
      });
      return ok(await reload(id), "Đã lên lịch kiểm kê, chụp tồn và phân công nhân viên kho", 201);
    },
  },
  {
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
      const counts = body !== undefined && body !== null && Object.keys(body as object).length > 0 ? parseBody(countsSchema, body).lines : [];
      const status = await prisma.$transaction(async (tx) => {
        await saveCounts(tx, check, counts, false);
        const lines = await tx.inventoryCheckDetail.findMany({ where: { checkId: check.id } });
        const missing = lines.filter((l) => l.countedQty === null);
        if (missing.length > 0) {
          throw new HttpError(422, "STK_CHECK_INCOMPLETE", `Còn ${missing.length} lô chưa nhập số đếm (ô trống không được hiểu là 0)`);
        }
        for (const l of lines) {
          await tx.inventoryCheckDetail.update({ where: { id: l.id }, data: { differenceQty: (l.countedQty as number) - l.snapshotQty } });
        }
        await tx.batch.updateMany({ where: { lockedByCheckId: check.id }, data: { lockedByCheckId: null } });
        const hasDiff = lines.some((l) => (l.countedQty as number) !== l.snapshotQty);
        if (!hasDiff) {
          await tx.inventoryCheck.update({ where: { id: check.id }, data: { status: "NO_DIFFERENCE", submittedAt: now } });
          return "NO_DIFFERENCE";
        }
        await adjustAll(tx, check.id, check.checkCode, user.id, now, "phiếu kiểm kê");
        await tx.inventoryCheck.update({
          where: { id: check.id },
          data: { status: "COMPLETED", submittedAt: now, approvedBy: user.id, approvedAt: now },
        });
        return "COMPLETED";
      });
      return ok(await reload(check.id), status === "NO_DIFFERENCE"
        ? "Không có chênh lệch, phiếu kiểm kê đã hoàn tất"
        : "Đã hoàn tất kiểm kê và tự động điều chỉnh tồn kho");
    },
  },
  {
    method: "POST",
    path: "/inventory-checks/:id/cancel",
    permission: ["STOCK_ADJUST_APPROVE", "STOCK_CHECK_CREATE"],
    handler: async ({ params }) => {
      const check = await findCheck(params.id);
      assertStatus(check, ["IN_PROGRESS"], "STK_CHECK_NOT_IN_PROGRESS", "Chỉ hủy được phiếu đang kiểm");
      await prisma.$transaction([
        prisma.batch.updateMany({ where: { lockedByCheckId: check.id }, data: { lockedByCheckId: null } }),
        prisma.inventoryCheck.update({ where: { id: check.id }, data: { status: "CANCELLED" } }),
      ]);
      return ok(await reload(check.id), "Đã hủy phiếu kiểm kê, các lô được mở khóa");
    },
  },
  {
    method: "POST",
    path: "/inventory-checks/:id/approve",
    permission: "STOCK_ADJUST_APPROVE",
    handler: async ({ params, now, user }) => {
      const check = await findCheck(params.id);
      assertStatus(check, ["WAITING_APPROVAL"], "STK_CHECK_NOT_WAITING", "Phiếu không ở trạng thái chờ duyệt");
      await prisma.$transaction(async (tx) => {
        await adjustAll(tx, check.id, check.checkCode, user.id, now, "phiếu kiểm kho");
        await tx.inventoryCheck.update({ where: { id: check.id }, data: { status: "APPROVED", approvedBy: user.id, approvedAt: now } });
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
      await prisma.inventoryCheck.update({
        where: { id: check.id },
        data: { status: "REJECTED", rejectReason: input.reason, approvedBy: user.id, approvedAt: now },
      });
      return ok(await reload(check.id), "Đã từ chối phiếu kiểm kho");
    },
  },
];
