import express, { type Request, type Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import prisma from "../config/prisma";
import { ADMIN_LOCKED_PERMISSIONS, hasPermission, isPermissionCode, type PermissionCode, type PermissionRequirement } from "../domain/permissions";
import { JWT_SECRET } from "./auth-config";
import { auditAfterRequest } from "./audit";
import { HttpError, type ApiResult } from "./http";

/** Người gọi API (theo access token). */
export interface CtxUser {
  id: number;
  employeeCode: string;
  username: string;
  fullName: string;
  roles: string[];
  mustChangePassword: boolean;
}

export interface Ctx {
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  headers: Request["headers"];
  user: CtxUser | null;
  permissions: PermissionCode[];
  accessToken: string | null;
  ip: string | null;
  now: Date;
  /** Request gốc (multipart, header...). */
  req: Request;
}

/** Ctx của route cần đăng nhập: `user` chắc chắn có. */
export type AuthCtx = Ctx & { user: CtxUser };

export interface Route {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Đường dẫn dưới `/api/v1`, ví dụ `/products/:sku/images/:imageId`. */
  path: string;
  public?: boolean;
  /** Quyền cần có (mảng = một trong các quyền). Bỏ trống = chỉ cần đăng nhập. */
  permission?: PermissionRequirement;
  /** Middleware Express chạy trước handler (multer...). */
  before?: express.RequestHandler[];
  handler: (ctx: AuthCtx) => Promise<ApiResult> | ApiResult;
}

/** Quyền hiệu lực của user theo bảng ROLE_PERMISSIONS; ADMIN luôn có quyền quản trị (luật 49). */
export async function permissionsOfUser(userId: number, roles: string[]): Promise<PermissionCode[]> {
  const rows = await prisma.rolePermission.findMany({
    where: { role: { userRoles: { some: { userId } } } },
    select: { permission: { select: { permissionCode: true, id: true } } },
    orderBy: { permission: { id: "asc" } },
  });
  const codes = new Set<string>(rows.map((r) => r.permission.permissionCode));
  if (roles.includes("ADMIN")) ADMIN_LOCKED_PERMISSIONS.forEach((c) => codes.add(c));
  const all = await prisma.permission.findMany({ select: { permissionCode: true }, orderBy: { id: "asc" } });
  return all.map((p) => p.permissionCode).filter((c): c is PermissionCode => codes.has(c) && isPermissionCode(c));
}

export async function loadCtxUser(userId: number): Promise<(CtxUser & { status: string }) | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, employeeCode: true, username: true, fullName: true, status: true, mustChangePassword: true,
      userRoles: { select: { role: { select: { roleCode: true } } } },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    employeeCode: user.employeeCode,
    username: user.username,
    fullName: user.fullName,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    roles: user.userRoles.map((r) => r.role.roleCode),
  };
}

function bearer(req: Request): string | null {
  const value = req.header("authorization") ?? "";
  return value.startsWith("Bearer ") ? value.slice(7) : null;
}

/** Access token hợp lệ thì trả user (chưa bị khóa), không thì null. */
async function userFromToken(token: string | null): Promise<CtxUser | null> {
  if (!token) return null;
  let payload: JwtPayload;
  try {
    const verified = jwt.verify(token, JWT_SECRET);
    if (typeof verified === "string") return null;
    payload = verified;
  } catch {
    return null;
  }
  if (typeof payload.userId !== "number") return null;
  const user = await loadCtxUser(payload.userId);
  if (!user || user.status !== "ACTIVE") return null;
  // Token phát trước lần đổi mật khẩu/khóa gần nhất thì đã bị thu hồi (luật 52)
  if (typeof payload.sid === "string") {
    const session = await prisma.refreshToken.findFirst({ where: { sessionId: payload.sid, revokedAt: null } });
    if (!session) return null;
  }
  return user;
}

function send(res: Response, result: ApiResult) {
  res.status(result.status).json(result.body);
}

export function buildRouter(routes: Route[]) {
  const router = express.Router();
  for (const route of routes) {
    const method = route.method.toLowerCase() as "get" | "post" | "put" | "patch" | "delete";
    router[method](route.path, ...(route.before ?? []), async (req: Request, res: Response) => {
      const accessToken = bearer(req);
      try {
        const user = await userFromToken(accessToken);
        if (!route.public && !user) {
          throw new HttpError(401, "AUTH_UNAUTHORIZED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn");
        }
        // Luật 47: chưa đổi mật khẩu lần đầu thì chỉ được gọi nhóm /auth và /users/me.
        if (user?.mustChangePassword && !route.public && !route.path.startsWith("/auth/") && route.path !== "/users/me") {
          throw new HttpError(403, "AUTH_PASSWORD_CHANGE_REQUIRED", "Bạn cần đổi mật khẩu lần đầu trước khi sử dụng hệ thống");
        }
        const permissions = user ? await permissionsOfUser(user.id, user.roles) : [];
        if (!route.public && !hasPermission(permissions, route.permission)) {
          throw new HttpError(403, "AUTH_FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
        }
        const query = new URLSearchParams();
        for (const [k, v] of Object.entries(req.query)) {
          if (typeof v === "string") query.set(k, v);
          else if (Array.isArray(v) && typeof v[0] === "string") query.set(k, v[0]);
        }
        const path = (req.baseUrl + req.path).replace(/^\/api\/v1/, "").replace(/\/+$/, "") || "/";
        const ctx = {
          method: route.method,
          path,
          params: req.params as Record<string, string>,
          query,
          body: req.body,
          headers: req.headers,
          user,
          permissions,
          accessToken,
          ip: req.ip ?? null,
          now: new Date(),
          req,
        } as AuthCtx;
        const result = await route.handler(ctx);
        if (route.method !== "GET") {
          await auditAfterRequest({ method: route.method, path, body: req.body, user, ip: ctx.ip }, result);
        }
        send(res, result);
      } catch (err) {
        if (err instanceof HttpError) {
          send(res, { status: err.status, body: { success: false, errorCode: err.errorCode, message: err.message, errors: err.errors } });
          return;
        }
        console.error(err);
        send(res, {
          status: 500,
          body: { success: false, errorCode: "COMMON_INTERNAL_ERROR", message: err instanceof Error ? err.message : "Lỗi máy chủ" },
        });
      }
    });
  }
  return router;
}
