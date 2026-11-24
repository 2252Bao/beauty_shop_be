import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import prisma from "../../config/prisma";
import { JWT_SECRET } from "./auth.config";

export interface AuthenticatedUser {
  userId: number;
  username: string;
  roles: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function sendAuthError(res: Response, status: number, errorCode: string, message: string) {
  return res.status(status).json({ success: false, errorCode, message });
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authorization = req.header("authorization");
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    return sendAuthError(res, 401, "AUTH_UNAUTHORIZED", "Vui lòng đăng nhập");
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as JwtPayload;
    if (typeof payload.userId !== "number" || typeof payload.username !== "string") {
      return sendAuthError(res, 401, "AUTH_TOKEN_INVALID", "Access token không hợp lệ hoặc đã hết hạn");
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        username: true,
        status: true,
        userRoles: { select: { role: { select: { roleCode: true } } } },
      },
    });
    if (!user || user.status !== "ACTIVE") {
      return sendAuthError(res, 401, "AUTH_TOKEN_INVALID", "Access token không hợp lệ hoặc đã hết hạn");
    }

    req.user = {
      userId: user.id,
      username: user.username,
      roles: user.userRoles.map(({ role }) => role.roleCode),
    };
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return sendAuthError(res, 401, "AUTH_TOKEN_INVALID", "Access token không hợp lệ hoặc đã hết hạn");
    }
    return next(error);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  return requireRoles("ADMIN")(req, res, next);
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user?.roles.some((role) => allowedRoles.includes(role))) {
      return sendAuthError(res, 403, "AUTH_FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
    }
    return next();
  };
}

export function requirePermission(permission: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return sendAuthError(res, 401, "AUTH_UNAUTHORIZED", "Vui lòng đăng nhập");
      }

      if (req.user.roles.includes("ADMIN")) {
        return next();
      }

      const roles = await prisma.role.findMany({
        where: { roleCode: { in: req.user.roles } },
        select: {
          rolePermissions: {
            select: { permission: { select: { permissionCode: true } } },
          },
        },
      });
      const permissions = new Set(
        roles.flatMap(({ rolePermissions }) =>
          rolePermissions.map(({ permission }) => permission.permissionCode)),
      );

      if (!permissions.has(permission)) {
        return sendAuthError(res, 403, "AUTH_FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}
