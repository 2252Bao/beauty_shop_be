import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, keywordOf, filterOf, notFound, num, ok, pageArgs, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { addDaysStr, dayVN, endOfDayVN, isoVN, startOfDayVN } from "../core/time";
import { SYSTEM_ROLES } from "../domain/permissions";
import { revokeAllSessions, toAuthUser } from "./auth";

const phone = z.string().trim().regex(/^[0-9]{10,11}$/, "Số điện thoại phải có 10–11 chữ số");

const createUserSchema = z.object({
  employeeCode: z.string().trim().optional(),
  username: z.string().trim().min(3, "Tên đăng nhập tối thiểu 3 ký tự"),
  password: z.string().min(8, "Mật khẩu tạm tối thiểu 8 ký tự"),
  fullName: z.string().trim().min(1, "Vui lòng nhập họ tên"),
  email: z.email("Email không hợp lệ"),
  phoneNumber: phone,
  roleIds: z.array(z.number().int()).min(1, "Chọn ít nhất 1 vai trò"),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1, "Vui lòng nhập họ tên").optional(),
  email: z.email("Email không hợp lệ").optional(),
  phoneNumber: phone.optional(),
  jobTitle: z.string().trim().optional(),
});

const lockSchema = z.object({ reason: z.string().trim().optional() }).optional();

const userInclude = { userRoles: { include: { role: true } } } satisfies Prisma.UserInclude;
type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

/** `UserItem` của FE. */
export function toUserItem(u: UserRow) {
  return {
    id: u.id,
    employeeCode: u.employeeCode,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    phoneNumber: u.phoneNumber,
    status: u.status === "LOCKED" ? "LOCKED" : "ACTIVE",
    roles: u.userRoles.map((r) => r.role.roleCode),
    jobTitle: u.jobTitle ?? undefined,
    lastLoginAt: isoVN(u.lastLoginAt) ?? undefined,
    lockReason: u.lockReason ?? undefined,
    lockedDate: isoVN(u.lockedAt) ?? undefined,
    lockedUntil: isoVN(u.lockedUntil),
    mustChangePassword: u.mustChangePassword,
    failedLoginCount: u.failedLoginCount,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const WEEKDAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "Đang mở ca từ 21:29" cho từng thu ngân đang có ca OPEN. */
async function openShiftLabels(userIds?: number[]): Promise<Map<number, string>> {
  const shifts = await prisma.cashierShift.findMany({
    where: { status: "OPEN", ...(userIds ? { cashierId: { in: userIds } } : {}) },
    select: { cashierId: true, openedAt: true },
    orderBy: { openedAt: "asc" },
  });
  return new Map(shifts.map((s) => [s.cashierId, `Đang mở ca từ ${isoVN(s.openedAt).slice(11, 16)}`]));
}

/**
 * Doanh thu thuần của một thu ngân trong [from, to], TRƯỚC làm tròn tiền mặt:
 * tiền hàng − giảm giá của đơn họ thu − (tiền hoàn − làm tròn) của phiếu trả họ xử lý. Cùng công thức với báo cáo doanh thu.
 */
async function cashierFigures(userId: number, from: Date, to: Date) {
  const [sales, refunds] = await Promise.all([
    prisma.order.aggregate({
      where: { cashierId: userId, status: "COMPLETED", completedAt: { gte: from, lte: to } },
      _sum: { subtotalAmount: true, discountAmount: true },
      _count: { _all: true },
    }),
    prisma.returnOrder.aggregate({
      where: { processedBy: userId, status: "COMPLETED", createdAt: { gte: from, lte: to } },
      _sum: { totalRefundAmount: true, roundingAdjustment: true },
      _count: { _all: true },
    }),
  ]);
  return {
    netRevenue: num(sales._sum.subtotalAmount) - num(sales._sum.discountAmount)
      - (num(refunds._sum.totalRefundAmount) - num(refunds._sum.roundingAdjustment)),
    orders: sales._count._all,
    returns: refunds._count._all,
  };
}

/** Số liệu hiệu suất cho trang chi tiết nhân viên: tháng hiện tại và 7 ngày gần nhất (giờ VN). */
async function performanceOf(userId: number, now: Date) {
  const today = dayVN(now);
  const month = await cashierFigures(userId, startOfDayVN(`${today.slice(0, 7)}-01`), endOfDayVN(today));
  const days = Array.from({ length: 7 }, (_, i) => addDaysStr(today, i - 6));
  const amounts = await Promise.all(days.map(async (d) => (await cashierFigures(userId, startOfDayVN(d), endOfDayVN(d))).netRevenue));
  const peak = Math.max(...amounts);
  return {
    monthlyNetRevenue: month.netRevenue,
    monthlyCompletedOrders: month.orders,
    monthlyReturnOrders: month.returns,
    returnRatePercent: month.orders > 0 ? round1((month.returns / month.orders) * 100) : 0,
    weeklyRevenue: days.map((date, i) => ({
      day: WEEKDAY_LABELS[new Date(`${date}T00:00:00Z`).getUTCDay()],
      date,
      amount: amounts[i],
      isPeak: peak > 0 && amounts[i] === peak,
    })),
  };
}

/** Thẻ thống kê trang nhân sự. "Đang mở ca" thay cho "đang online" (hệ thống không theo dõi online). */
async function userSummary() {
  const [users, open] = await Promise.all([
    prisma.user.findMany({ select: { id: true, status: true, userRoles: { select: { role: { select: { roleCode: true } } } } } }),
    prisma.cashierShift.findMany({
      where: { status: "OPEN" },
      select: { cashierId: true, openedAt: true, cashier: { select: { employeeCode: true, fullName: true } } },
      orderBy: { openedAt: "asc" },
    }),
  ]);
  const byRole: Record<string, number> = Object.fromEntries(SYSTEM_ROLES.map((r) => [r, 0]));
  for (const u of users) for (const r of u.userRoles) byRole[r.role.roleCode] = (byRole[r.role.roleCode] ?? 0) + 1;
  const locked = users.filter((u) => u.status === "LOCKED").length;
  return {
    totalUsers: users.length,
    activeUsers: users.length - locked,
    lockedUsers: locked,
    byRole,
    openShiftCount: open.length,
    openShifts: open.map((s) => ({
      userId: s.cashierId, employeeCode: s.cashier.employeeCode, fullName: s.cashier.fullName, openedAt: isoVN(s.openedAt),
    })),
  };
}

async function findUser(idOrCode: string): Promise<UserRow> {
  const id = /^\d+$/.test(idOrCode) ? Number(idOrCode) : -1;
  const found = await prisma.user.findFirst({
    where: {
      OR: [
        { id },
        { employeeCode: { equals: idOrCode, mode: "insensitive" } },
        { username: { equals: idOrCode, mode: "insensitive" } },
      ],
    },
    include: userInclude,
  });
  if (!found) throw notFound("USER_NOT_FOUND", "Không tìm thấy tài khoản nhân viên");
  return found;
}

export const userRoutes: Route[] = [
  {
    method: "GET",
    path: "/users/me",
    handler: async ({ user }) => ok(await toAuthUser(user.id), "Lấy thông tin tài khoản thành công"),
  },
  {
    // Đặt trước `/users/:idOrCode` để "summary" không bị hiểu là mã nhân viên.
    method: "GET",
    path: "/users/summary",
    permission: "USER_MANAGE",
    handler: async () => ok(await userSummary(), "Lấy thống kê nhân sự thành công"),
  },
  {
    method: "GET",
    path: "/users",
    permission: "USER_MANAGE",
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const role = filterOf(query, "role");
      const status = filterOf(query, "status");
      const where: Prisma.UserWhereInput = {
        ...(kw ? {
          OR: ["fullName", "employeeCode", "username", "email", "phoneNumber"].map((f) => ({
            [f]: { contains: kw, mode: "insensitive" },
          })),
        } : {}),
        ...(role ? { userRoles: { some: { role: { roleCode: role } } } } : {}),
        ...(status ? { status } : {}),
      };
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.user.findMany({ where, include: userInclude, orderBy: { id: "desc" }, skip, take }),
        prisma.user.count({ where }),
      ]);
      const shiftLabels = await openShiftLabels(rows.map((r) => r.id));
      const items = rows.map((r) => ({ ...toUserItem(r), currentShiftLabel: shiftLabels.get(r.id) }));
      return ok({ items, page, pageSize, totalItems }, "Lấy danh sách người dùng thành công");
    },
  },
  {
    method: "POST",
    path: "/users",
    permission: "USER_MANAGE",
    handler: async ({ body }) => {
      const input = parseBody(createUserSchema, body);
      let employeeCode = input.employeeCode?.toUpperCase();
      if (!employeeCode) {
        const codes = await prisma.user.findMany({ select: { employeeCode: true } });
        const max = codes.reduce((m, u) => Math.max(m, Number(/^NV(\d+)$/i.exec(u.employeeCode)?.[1] ?? 0)), 0);
        employeeCode = `NV${String(max + 1).padStart(4, "0")}`;
      }
      const dup = await prisma.user.findFirst({
        where: {
          OR: [
            { username: { equals: input.username, mode: "insensitive" } },
            { employeeCode: { equals: employeeCode, mode: "insensitive" } },
            { email: { equals: input.email, mode: "insensitive" } },
          ],
        },
      });
      if (dup) throw new HttpError(409, "USER_EXISTED", "Tên đăng nhập, mã nhân viên hoặc email đã tồn tại");
      const roleIds = [...new Set(input.roleIds)];
      const roles = await prisma.role.findMany({ where: { id: { in: roleIds } } });
      if (roles.length !== roleIds.length) throw new HttpError(400, "ROLE_NOT_FOUND", "Vai trò không tồn tại");
      const created = await prisma.user.create({
        data: {
          employeeCode,
          username: input.username,
          fullName: input.fullName,
          email: input.email,
          phoneNumber: input.phoneNumber,
          passwordHash: await bcrypt.hash(input.password, 10),
          status: "ACTIVE",
          mustChangePassword: true,
          jobTitle: "Nhân sự vận hành điểm bán",
          userRoles: { create: roleIds.map((roleId) => ({ roleId })) },
        },
      });
      return ok({ id: created.id, employeeCode: created.employeeCode, username: created.username },
        "Tạo tài khoản nhân viên thành công", 201);
    },
  },
  {
    method: "GET",
    path: "/users/:idOrCode",
    permission: "USER_MANAGE",
    handler: async ({ params, now }) => {
      const target = await findUser(params.idOrCode);
      const [shiftLabels, performance] = await Promise.all([openShiftLabels([target.id]), performanceOf(target.id, now)]);
      return ok({ ...toUserItem(target), currentShiftLabel: shiftLabels.get(target.id), ...performance });
    },
  },
  {
    method: "PATCH",
    path: "/users/:id",
    permission: "USER_MANAGE",
    handler: async ({ params, body }) => {
      const input = parseBody(updateUserSchema, body);
      const target = await findUser(params.id);
      if (input.email) {
        const dup = await prisma.user.findFirst({
          where: { id: { not: target.id }, email: { equals: input.email, mode: "insensitive" } },
        });
        if (dup) throw new HttpError(409, "USER_EXISTED", "Email đã được dùng cho tài khoản khác");
      }
      const updated = await prisma.user.update({ where: { id: target.id }, data: input, include: userInclude });
      return ok(toUserItem(updated), "Cập nhật thông tin nhân viên thành công");
    },
  },
  {
    method: "POST",
    path: "/users/:id/lock",
    permission: "USER_MANAGE",
    handler: async ({ params, body, user, now }) => {
      const input = parseBody(lockSchema, body);
      const target = await findUser(params.id);
      if (target.id === user.id) {
        throw new HttpError(422, "AUTH_CANNOT_LOCK_SELF", "Không thể tự khóa tài khoản của chính mình");
      }
      if (target.status === "LOCKED") throw new HttpError(409, "USER_ALREADY_LOCKED", "Tài khoản đã bị khóa");
      const updated = await prisma.user.update({
        where: { id: target.id },
        data: { status: "LOCKED", lockReason: input?.reason || "Tạm khóa bởi quản trị viên", lockedAt: now },
        include: userInclude,
      });
      await revokeAllSessions(target.id); // luật 52
      return ok(toUserItem(updated), "Đã khóa tài khoản nhân viên");
    },
  },
  {
    method: "POST",
    path: "/users/:id/unlock",
    permission: "USER_MANAGE",
    handler: async ({ params }) => {
      const target = await findUser(params.id);
      if (target.status !== "LOCKED" && !target.lockedUntil) {
        throw new HttpError(409, "USER_NOT_LOCKED", "Tài khoản đang hoạt động");
      }
      const updated = await prisma.user.update({
        where: { id: target.id },
        data: { status: "ACTIVE", lockReason: null, lockedAt: null, lockedUntil: null, failedLoginCount: 0 },
        include: userInclude,
      });
      return ok(toUserItem(updated), "Đã mở khóa tài khoản nhân viên");
    },
  },
];
