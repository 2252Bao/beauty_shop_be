import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import type { CreateUserInput, ListUsersQuery } from "./user.schema";

function createServiceError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

export class UserService {
  async getUsers(query: ListUsersQuery) {
    const now = new Date();
    const conditions: Prisma.UserWhereInput[] = [];
    if (query.keyword?.trim()) {
      conditions.push({ OR: [
        { employeeCode: { contains: query.keyword.trim(), mode: "insensitive" } },
        { fullName: { contains: query.keyword.trim(), mode: "insensitive" } },
        { username: { contains: query.keyword.trim(), mode: "insensitive" } },
      ] });
    }

    if (query.status === "ACTIVE") {
      conditions.push({
        status: "ACTIVE",
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      });
    } else if (query.status === "LOCKED") {
      conditions.push({
        OR: [{ status: { not: "ACTIVE" } }, { lockedUntil: { gt: now } }],
      });
    }
    const where: Prisma.UserWhereInput = conditions.length ? { AND: conditions } : {};

    const skip = (query.page - 1) * query.pageSize;
    const [users, totalItems] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: query.pageSize,
        orderBy: { id: "asc" },
        select: {
          id: true,
          employeeCode: true,
          username: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          status: true,
          lockedUntil: true,
          mustChangePassword: true,
          userRoles: { select: { role: { select: { roleCode: true } } } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      items: users.map(({ userRoles, lockedUntil, ...user }) => ({
        ...user,
        status: user.status !== "ACTIVE" || (lockedUntil !== null && lockedUntil > now) ? "LOCKED" : "ACTIVE",
        roles: userRoles.map(({ role }) => role.roleCode),
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async createUser(input: CreateUserInput) {
    const uniqueUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username: input.username },
          { employeeCode: input.employeeCode },
          { email: input.email },
        ],
      },
      select: { id: true },
    });
    if (uniqueUser) {
      throw createServiceError(409, "USER_EXISTED", "Tên đăng nhập, mã nhân viên hoặc email đã tồn tại");
    }

    const rolesCount = await prisma.role.count({ where: { id: { in: input.roleIds } } });
    if (rolesCount !== new Set(input.roleIds).size) {
      throw createServiceError(422, "COMMON_VALIDATION_FAILED", "Một hoặc nhiều vai trò không tồn tại");
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    try {
      const user = await prisma.user.create({
        data: {
          employeeCode: input.employeeCode,
          username: input.username,
          passwordHash,
          fullName: input.fullName,
          email: input.email,
          phoneNumber: input.phoneNumber,
          mustChangePassword: true,
          userRoles: {
            create: [...new Set(input.roleIds)].map((roleId) => ({ role: { connect: { id: roleId } } })),
          },
        },
        select: { id: true, employeeCode: true, username: true },
      });
      return user;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw createServiceError(409, "USER_EXISTED", "Tên đăng nhập, mã nhân viên hoặc email đã tồn tại");
      }
      throw error;
    }
  }

  async getMe(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        employeeCode: true,
        username: true,
        fullName: true,
        email: true,
        phoneNumber: true,
        userRoles: {
          select: {
            role: {
              select: {
                roleCode: true,
                rolePermissions: { select: { permission: { select: { permissionCode: true } } } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw createServiceError(404, "AUTH_USER_NOT_FOUND", "Tài khoản không tồn tại");
    }

    const roles = user.userRoles.map(({ role }) => role.roleCode);
    const permissions = new Set(
      user.userRoles.flatMap(({ role }) =>
        role.rolePermissions.map(({ permission }) => permission.permissionCode),
      ),
    );
    const { userRoles: _userRoles, ...profile } = user;
    return { ...profile, roles, permissions: Array.from(permissions) };
  }

  async unlock(username: string) {
    const user = await prisma.user.findUnique({
      where: { username },
      select: { id: true, username: true, status: true },
    });
    if (!user) {
      throw createServiceError(404, "USER_NOT_FOUND", "Không tìm thấy tài khoản");
    }
    if (user.status !== "ACTIVE") {
      throw createServiceError(
        409,
        "USER_ACCOUNT_INACTIVE",
        "Tài khoản đã bị vô hiệu hóa; mở khóa không kích hoạt lại tài khoản",
      );
    }

    const result = await prisma.user.updateMany({
      where: { id: user.id, status: "ACTIVE" },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
    if (result.count === 0) {
      throw createServiceError(
        409,
        "USER_ACCOUNT_INACTIVE",
        "Tài khoản đã bị vô hiệu hóa; mở khóa không kích hoạt lại tài khoản",
      );
    }

    return {
      username: user.username,
      status: "ACTIVE",
      failedLoginCount: 0,
      lockedUntil: null,
    };
  }
}
