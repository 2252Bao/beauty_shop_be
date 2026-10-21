import prisma from "../../config/prisma";

function createServiceError(statusCode: number, errorCode: string, message: string) {
  return Object.assign(new Error(message), { statusCode, errorCode });
}

export class RbacService {
  getRoles() {
    return prisma.role.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        roleCode: true,
        roleName: true,
        isSystem: true,
        _count: { select: { userRoles: true } },
      },
    });
  }

  async getPermissions() {
    const permissions = await prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { id: "asc" }],
      select: { id: true, permissionCode: true, permissionName: true, module: true },
    });
    return permissions.reduce<Record<string, Array<{ id: number; permissionCode: string; permissionName: string }>>>(
      (groups, { module, ...permission }) => {
        (groups[module] ??= []).push(permission);
        return groups;
      },
      {},
    );
  }

  async updateRolePermissions(roleId: number, permissionIds: number[]) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (!role) {
      throw createServiceError(404, "RBAC_ROLE_NOT_FOUND", "Không tìm thấy vai trò");
    }
    if (role.roleCode === "ADMIN") {
      throw createServiceError(400, "CANNOT_MODIFY_ADMIN", "Không thể thay đổi quyền của vai trò ADMIN");
    }

    const uniqueIds = [...new Set(permissionIds)];
    const permissionsCount = uniqueIds.length
      ? await prisma.permission.count({ where: { id: { in: uniqueIds } } })
      : 0;
    if (permissionsCount !== uniqueIds.length) {
      throw createServiceError(400, "RBAC_PERMISSION_NOT_FOUND", "Một hoặc nhiều quyền hạn không tồn tại");
    }

    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(uniqueIds.length
        ? [
            prisma.rolePermission.createMany({
              data: uniqueIds.map((permissionId) => ({ roleId, permissionId })),
            }),
          ]
        : []),
    ]);

    return { roleId, totalPermissions: uniqueIds.length };
  }
}
