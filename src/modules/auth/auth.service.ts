import prisma from "../../config/prisma";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { JWT_EXPIRES_IN, JWT_SECRET } from "./auth.config";

const REFRESH_EXPIRES_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

export class AuthService {
  // UC-AUTH-01: Đăng nhập hệ thống
  async login(username?: string, password?: string) {
    if (!username || !password) {
      const err: any = new Error("Tên đăng nhập và mật khẩu là bắt buộc");
      err.statusCode = 422;
      err.errorCode = "COMMON_VALIDATION_FAILED";
      throw err;
    }

    const user = await prisma.user.findUnique({
      where: { username },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      const err: any = new Error("Tên đăng nhập hoặc mật khẩu không chính xác");
      err.statusCode = 401;
      err.errorCode = "AUTH_INVALID_CREDENTIALS";
      throw err;
    }

    // Kiểm tra tài khoản bị khóa do nhập sai hoặc vô hiệu hóa
    if (user.status !== "ACTIVE" || (user.lockedUntil && user.lockedUntil > new Date())) {
      const err: any = new Error("Tài khoản đang bị khóa do nhập sai quá 5 lần hoặc bị vô hiệu hóa");
      err.statusCode = 403;
      err.errorCode = "AUTH_ACCOUNT_LOCKED";
      throw err;
    }

    // Kiểm tra mật khẩu
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      const newFailedCount = user.failedLoginCount + 1;
      const updateData: any = { failedLoginCount: newFailedCount };

      if (newFailedCount >= 5) {
        updateData.lockedUntil = new Date(Date.now() + 30 * 60 * 1000); // Khóa 30 phút
      }

      await prisma.user.update({
        where: { id: user.id },
        data: updateData,
      });

      if (newFailedCount >= 5) {
        const err: any = new Error("Tài khoản đang bị khóa do nhập sai quá 5 lần hoặc bị vô hiệu hóa");
        err.statusCode = 403;
        err.errorCode = "AUTH_ACCOUNT_LOCKED";
        throw err;
      }

      const err: any = new Error("Tên đăng nhập hoặc mật khẩu không chính xác");
      err.statusCode = 401;
      err.errorCode = "AUTH_INVALID_CREDENTIALS";
      throw err;
    }

    // Reset số lần đăng nhập sai khi thành công
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    // Thu thập danh sách Roles & Permissions
    const roles: string[] = [];
    const permissionSet = new Set<string>();

    for (const ur of user.userRoles) {
      roles.push(ur.role.roleCode);
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.permissionCode);
      }
    }

    // Tạo Access Token
    const accessToken = jwt.sign(
      {
        userId: user.id,
        username: user.username,
        roles,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Tạo Refresh Token và lưu SHA-256 hash
    const rawRefreshToken = crypto.randomUUID();
    const tokenHash = crypto.createHash("sha256").update(rawRefreshToken).digest("hex");
    const expiresAt = new Date(Date.now() + REFRESH_EXPIRES_MS);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: {
        id: user.id,
        employeeCode: user.employeeCode,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
        roles,
        permissions: Array.from(permissionSet),
      },
    };
  }

  // UC-AUTH-02: Làm mới Access Token
  async refreshToken(rawRefreshToken?: string) {
    if (!rawRefreshToken) {
      const err: any = new Error("Refresh token không hợp lệ hoặc đã hết hạn");
      err.statusCode = 401;
      err.errorCode = "AUTH_REFRESH_TOKEN_INVALID";
      throw err;
    }

    const tokenHash = crypto.createHash("sha256").update(rawRefreshToken).digest("hex");

    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            userRoles: {
              include: { role: true },
            },
          },
        },
      },
    });

    if (!storedToken || storedToken.revokedAt !== null || storedToken.expiresAt < new Date()) {
      const err: any = new Error("Refresh token không hợp lệ hoặc đã hết hạn");
      err.statusCode = 401;
      err.errorCode = "AUTH_REFRESH_TOKEN_INVALID";
      throw err;
    }

    // Thu hồi token cũ (Token Rotation)
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });

    const roles = storedToken.user.userRoles.map((ur) => ur.role.roleCode);
    const newAccessToken = jwt.sign(
      {
        userId: storedToken.user.id,
        username: storedToken.user.username,
        roles,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    const newRawRefreshToken = crypto.randomUUID();
    const newTokenHash = crypto.createHash("sha256").update(newRawRefreshToken).digest("hex");

    await prisma.refreshToken.create({
      data: {
        userId: storedToken.user.id,
        tokenHash: newTokenHash,
        expiresAt: new Date(Date.now() + REFRESH_EXPIRES_MS),
      },
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRawRefreshToken,
    };
  }

  // UC-AUTH-03: Đổi mật khẩu
  async changePassword(userId: number, oldPassword?: string, newPassword?: string) {
    if (!oldPassword || !newPassword) {
      const err: any = new Error("Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm chữ hoa, chữ thường và chữ số");
      err.statusCode = 422;
      err.errorCode = "AUTH_PASSWORD_POLICY_VIOLATED";
      throw err;
    }

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      const err: any = new Error("Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm chữ hoa, chữ thường và chữ số");
      err.statusCode = 422;
      err.errorCode = "AUTH_PASSWORD_POLICY_VIOLATED";
      throw err;
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      const err: any = new Error("Tài khoản không tồn tại");
      err.statusCode = 404;
      err.errorCode = "AUTH_USER_NOT_FOUND";
      throw err;
    }

    const isMatch = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!isMatch) {
      const err: any = new Error("Mật khẩu hiện tại không đúng");
      err.statusCode = 400;
      err.errorCode = "AUTH_OLD_PASSWORD_INCORRECT";
      throw err;
    }

    const newHash = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newHash, mustChangePassword: false },
      }),
      prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return null;
  }

  // UC-AUTH-04: Đăng xuất
  async logout(userId: number, rawRefreshToken?: string) {
    if (rawRefreshToken) {
      const tokenHash = crypto.createHash("sha256").update(rawRefreshToken).digest("hex");
      await prisma.refreshToken.updateMany({
        where: { userId, tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return null;
  }
}