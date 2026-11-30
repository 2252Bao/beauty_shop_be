import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import prisma from "../config/prisma";
import { JWT_EXPIRES_IN, JWT_SECRET } from "../core/auth-config";
import { HttpError, fail, ok, parseBody } from "../core/http";
import { loadCtxUser, permissionsOfUser, type Route } from "../core/router";
import { addMinutes, isoVN } from "../core/time";

/** Luật 46: sai 5 lần thì khóa 15 phút. */
const MAX_FAILED_LOGIN = 5;
const TEMP_LOCK_MINUTES = 15;
const REFRESH_EXPIRES_MS = 7 * 24 * 60 * 60 * 1000;
export const PASSWORD_POLICY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

const loginSchema = z.object({
  username: z.string().trim().min(1, "Vui lòng nhập tên đăng nhập"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});
const refreshSchema = z.object({ refreshToken: z.string().min(1, "Thiếu refresh token") });
const changePasswordSchema = z.object({
  oldPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
  newPassword: z.string().min(1, "Vui lòng nhập mật khẩu mới"),
});
const logoutSchema = z.object({ refreshToken: z.string().optional() }).optional();

const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

/** `AuthUser` của FE. */
export async function toAuthUser(userId: number) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { userRoles: { include: { role: true } } },
  });
  const roles = user.userRoles.map((r) => r.role.roleCode);
  return {
    id: user.id,
    employeeCode: user.employeeCode,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    mustChangePassword: user.mustChangePassword,
    roles,
    permissions: await permissionsOfUser(user.id, roles),
  };
}

/** Phát cặp token. `sessionId` giữ nguyên qua các lần làm mới để thu hồi cả phiên. */
async function issueTokens(userId: number, sessionId: string = crypto.randomUUID()) {
  const accessToken = jwt.sign({ userId, sid: sessionId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  const refreshToken = crypto.randomBytes(32).toString("hex");
  await prisma.refreshToken.create({
    data: { userId, sessionId, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + REFRESH_EXPIRES_MS) },
  });
  return { accessToken, refreshToken };
}

/** Thu hồi mọi phiên của tài khoản (khóa, đổi mật khẩu — luật 52). */
export async function revokeAllSessions(userId: number) {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

const formatTime = (d: Date) => isoVN(d).slice(11, 16);

export const authRoutes: Route[] = [
  {
    method: "POST",
    path: "/auth/login",
    public: true,
    handler: async ({ body, now }) => {
      const input = parseBody(loginSchema, body);
      const key = input.username.trim();
      const user = await prisma.user.findFirst({
        where: {
          OR: [
            { username: { equals: key, mode: "insensitive" } },
            { employeeCode: { equals: key, mode: "insensitive" } },
          ],
        },
      });
      if (!user) throw new HttpError(401, "AUTH_INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu không chính xác");
      if (user.status === "LOCKED") {
        throw new HttpError(403, "AUTH_ACCOUNT_LOCKED", "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên");
      }
      if (user.lockedUntil && user.lockedUntil > now) {
        throw new HttpError(403, "AUTH_ACCOUNT_TEMP_LOCKED",
          `Tài khoản tạm khóa do nhập sai ${MAX_FAILED_LOGIN} lần. Thử lại sau ${formatTime(user.lockedUntil)}`);
      }
      const matches = await bcrypt.compare(input.password, user.passwordHash);
      if (!matches) {
        const failed = user.failedLoginCount + 1;
        if (failed >= MAX_FAILED_LOGIN) {
          await prisma.user.update({
            where: { id: user.id },
            data: { failedLoginCount: 0, lockedUntil: addMinutes(now, TEMP_LOCK_MINUTES) },
          });
          return fail(403, "AUTH_ACCOUNT_TEMP_LOCKED",
            `Tài khoản tạm khóa ${TEMP_LOCK_MINUTES} phút do nhập sai ${MAX_FAILED_LOGIN} lần`);
        }
        await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: failed } });
        return fail(401, "AUTH_INVALID_CREDENTIALS",
          `Tên đăng nhập hoặc mật khẩu không chính xác (sai ${failed}/${MAX_FAILED_LOGIN})`);
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
      });
      const tokens = await issueTokens(user.id);
      return ok({ ...tokens, user: await toAuthUser(user.id) }, "Đăng nhập thành công");
    },
  },
  {
    method: "POST",
    path: "/auth/refresh-token",
    public: true,
    handler: async ({ body, now }) => {
      const input = parseBody(refreshSchema, body);
      const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(input.refreshToken) } });
      const user = stored ? await loadCtxUser(stored.userId) : null;
      if (!stored || stored.revokedAt || stored.expiresAt < now || !user || user.status !== "ACTIVE") {
        throw new HttpError(401, "AUTH_REFRESH_TOKEN_INVALID", "Refresh token không hợp lệ hoặc đã hết hạn");
      }
      await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: now } });
      const tokens = await issueTokens(stored.userId, stored.sessionId || undefined);
      return ok(tokens, "Làm mới token thành công");
    },
  },
  {
    method: "POST",
    path: "/auth/logout",
    public: true,
    handler: async ({ body, accessToken, now }) => {
      const input = parseBody(logoutSchema, body);
      if (input?.refreshToken) {
        const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(input.refreshToken) } });
        if (stored) {
          await prisma.refreshToken.updateMany({
            where: stored.sessionId ? { sessionId: stored.sessionId } : { id: stored.id },
            data: { revokedAt: now },
          });
        }
      }
      if (accessToken) {
        const payload = jwt.decode(accessToken) as { sid?: string } | null;
        if (payload?.sid) {
          await prisma.refreshToken.updateMany({ where: { sessionId: payload.sid, revokedAt: null }, data: { revokedAt: now } });
        }
      }
      return ok(null, "Đăng xuất thành công");
    },
  },
  {
    method: "POST",
    path: "/auth/change-password",
    handler: async ({ body, user, accessToken }) => {
      const input = parseBody(changePasswordSchema, body);
      const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      if (!(await bcrypt.compare(input.oldPassword, me.passwordHash))) {
        throw new HttpError(400, "AUTH_OLD_PASSWORD_INCORRECT", "Mật khẩu hiện tại không đúng");
      }
      if (!PASSWORD_POLICY.test(input.newPassword)) {
        throw new HttpError(422, "AUTH_PASSWORD_POLICY_VIOLATED",
          "Mật khẩu mới phải có tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số");
      }
      await prisma.user.update({
        where: { id: me.id },
        data: { passwordHash: await bcrypt.hash(input.newPassword, 10), mustChangePassword: false },
      });
      // Giữ phiên hiện tại, thu hồi các phiên khác
      const sid = accessToken ? (jwt.decode(accessToken) as { sid?: string } | null)?.sid : undefined;
      await prisma.refreshToken.updateMany({
        where: { userId: me.id, revokedAt: null, ...(sid ? { NOT: { sessionId: sid } } : {}) },
        data: { revokedAt: new Date() },
      });
      return ok(null, "Đổi mật khẩu thành công");
    },
  },
];
