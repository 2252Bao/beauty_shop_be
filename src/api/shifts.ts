import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, filterOf, keywordOf, notFound, ok, paginate, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { compactDayVN } from "../core/time";
import { canSeeAll } from "./orders";
import { orderInclude, returnInclude, shiftInclude, summarizeShift, toOrderListItem, toReturnListItem, toShift } from "./sales-lib";
import { nextDailyCode } from "./stock-lib";

const openSchema = z.object({
  openingCash: z.number({ error: "Số tiền đầu ca phải là số" }).int("Số tiền đầu ca phải là số nguyên").min(0, "Số tiền đầu ca không được âm"),
});
const closeSchema = z.object({
  actualCash: z.number({ error: "Số tiền thực đếm phải là số" }).int("Số tiền thực đếm phải là số nguyên").min(0, "Số tiền thực đếm không được âm"),
  note: z.string().trim().optional(),
});

async function findShift(id: string) {
  const shift = await prisma.cashierShift.findUnique({ where: { id: /^\d+$/.test(id) ? Number(id) : -1 }, include: shiftInclude });
  if (!shift) throw notFound("POS_SHIFT_NOT_FOUND", "Không tìm thấy ca làm việc");
  return shift;
}

export const shiftRoutes: Route[] = [
  {
    method: "GET",
    path: "/shifts/current",
    permission: "POS_VIEW",
    handler: async ({ user }) => {
      const shift = await prisma.cashierShift.findFirst({ where: { cashierId: user.id, status: "OPEN" }, include: shiftInclude });
      return ok({ hasOpenShift: Boolean(shift), shift: shift ? toShift(shift) : null }, "Lấy thông tin ca làm việc hiện tại thành công");
    },
  },
  {
    method: "GET",
    path: "/shifts",
    permission: "POS_VIEW",
    handler: async ({ query, user, permissions }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const where: Prisma.CashierShiftWhereInput = {
        ...(canSeeAll(permissions) ? {} : { cashierId: user.id }),
        ...(status ? { status } : {}),
        ...(kw ? { OR: [{ shiftCode: { contains: kw, mode: "insensitive" } }, { cashier: { fullName: { contains: kw, mode: "insensitive" } } }] } : {}),
      };
      const rows = await prisma.cashierShift.findMany({ where, include: shiftInclude, orderBy: { openedAt: "desc" } });
      const page = paginate(rows, query, 10);
      const items = await Promise.all(page.items.map(async (s) => ({ ...toShift(s), summary: await summarizeShift(prisma, s) })));
      return ok({ ...page, items }, "Lấy lịch sử ca thành công");
    },
  },
  {
    method: "GET",
    path: "/shifts/:id",
    permission: "POS_VIEW",
    handler: async ({ params, user, permissions }) => {
      const shift = await findShift(params.id);
      if (!canSeeAll(permissions) && shift.cashierId !== user.id) {
        throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn chỉ được xem ca của chính mình");
      }
      const [orders, returns] = await Promise.all([
        prisma.order.findMany({ where: { shiftId: shift.id }, include: orderInclude, orderBy: { createdAt: "desc" } }),
        prisma.returnOrder.findMany({ where: { shiftId: shift.id }, include: returnInclude, orderBy: { createdAt: "desc" } }),
      ]);
      return ok({
        shift: toShift(shift),
        summary: await summarizeShift(prisma, shift),
        orders: orders.map(toOrderListItem),
        returns: returns.map(toReturnListItem),
      }, "Lấy chi tiết ca thành công");
    },
  },
  {
    method: "POST",
    path: "/shifts/open",
    permission: "POS_SHIFT_OPEN",
    handler: async ({ body, user, now }) => {
      const input = parseBody(openSchema, body);
      if (await prisma.cashierShift.findFirst({ where: { cashierId: user.id, status: "OPEN" } })) {
        throw new HttpError(409, "POS_SHIFT_ALREADY_OPEN", "Bạn đang có một ca làm việc chưa chốt"); // luật 35
      }
      const shiftCode = await nextDailyCode("CA", compactDayVN(now), 2, async (head) =>
        (await prisma.cashierShift.findMany({ where: { shiftCode: { startsWith: head } }, select: { shiftCode: true } })).map((s) => s.shiftCode));
      const shift = await prisma.cashierShift.create({
        data: { shiftCode, cashierId: user.id, openedAt: now, openingCash: input.openingCash, status: "OPEN" },
        include: shiftInclude,
      });
      return ok(toShift(shift), "Mở ca làm việc thành công", 201);
    },
  },
  {
    method: "POST",
    path: "/shifts/:id/close",
    permission: "POS_SHIFT_CLOSE",
    handler: async ({ params, body, user, now, ip }) => {
      const input = parseBody(closeSchema, body);
      const shift = await findShift(params.id);
      if (shift.cashierId !== user.id) throw new HttpError(403, "POS_SHIFT_NOT_OWNER", "Chỉ thu ngân mở ca mới được chốt ca");
      if (shift.status !== "OPEN") throw new HttpError(409, "POS_SHIFT_NOT_OPEN", "Ca làm việc đã được chốt");
      const summary = await summarizeShift(prisma, shift);
      if (summary.draftCount > 0) {
        throw new HttpError(422, "POS_SHIFT_HAS_DRAFT", `Ca còn ${summary.draftCount} đơn nháp, hãy hoàn tất hoặc hủy trước khi chốt ca`);
      }
      const difference = input.actualCash - summary.expectedCash;
      if (difference !== 0 && !input.note) {
        throw new HttpError(422, "POS_SHIFT_NOTE_REQUIRED", "Tiền lệch so với kỳ vọng, vui lòng nhập giải trình");
      }
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.cashierShift.update({
          where: { id: shift.id },
          data: {
            status: "CLOSED", closedAt: now, closedBy: user.id, expectedCash: summary.expectedCash, actualCash: input.actualCash,
            differenceAmount: difference, note: input.note || null,
          },
          include: shiftInclude,
        });
        await writeAudit(tx, user, {
          action: "CLOSE_SHIFT", module: "POS", entityType: "SHIFT", entityId: shift.id,
          details: {
            note: input.note || undefined,
            after: { shiftCode: shift.shiftCode, expectedCash: summary.expectedCash, actualCash: input.actualCash, differenceAmount: difference },
          },
        }, ip);
        return row;
      });
      return ok({ shift: toShift(updated), summary }, "Chốt ca thành công");
    },
  },
  {
    method: "POST",
    path: "/shifts/:id/confirm-handover",
    permission: "POS_SHIFT_HANDOVER_CONFIRM",
    handler: async ({ params, user, ip }) => {
      const shift = await findShift(params.id);
      if (shift.status !== "CLOSED") throw new HttpError(409, "POS_SHIFT_NOT_CLOSED", "Chỉ xác nhận bàn giao cho ca đã chốt");
      if (shift.handoverConfirmedBy !== null) throw new HttpError(409, "POS_HANDOVER_ALREADY_CONFIRMED", "Ca này đã được xác nhận bàn giao");
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.cashierShift.update({ where: { id: shift.id }, data: { handoverConfirmedBy: user.id }, include: shiftInclude });
        await writeAudit(tx, user, {
          action: "CONFIRM_HANDOVER", module: "POS", entityType: "SHIFT", entityId: shift.id,
          details: { note: `Ca ${shift.shiftCode}, thu ngân ${shift.cashier.fullName}`, after: { differenceAmount: Number(shift.differenceAmount ?? 0) } },
        }, ip);
        return row;
      });
      return ok(toShift(updated), "Đã xác nhận bàn giao ca");
    },
  },
];
