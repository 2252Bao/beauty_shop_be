import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, keywordOf, filterOf, notFound, ok, pageArgs, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { isoVN } from "../core/time";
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
      return ok({ items: rows.map(toUserItem), page, pageSize, totalItems }, "Lấy danh sách người dùng thành công");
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
    handler: async ({ params }) => ok(toUserItem(await findUser(params.idOrCode))),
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
