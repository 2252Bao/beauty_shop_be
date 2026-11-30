import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, notFound, ok, parseBody } from "../core/http";
import type { Route } from "../core/router";
import {
  ADMIN_LOCKED_PERMISSIONS, ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, PERMISSION_MODULE_TITLES,
  type PermissionCode, type PermissionModule, type SystemRole,
} from "../domain/permissions";

const updateSchema = z.object({
  permissionIds: z.array(z.number().int(), { error: "Danh sách quyền không hợp lệ" }),
});

/** `RbacRole[]` của FE. */
async function listRoles() {
  const roles = await prisma.role.findMany({
    orderBy: { id: "asc" },
    include: { rolePermissions: { select: { permissionId: true } }, _count: { select: { userRoles: true } } },
  });
  return roles.map((r) => ({
    id: r.id,
    roleCode: r.roleCode,
    roleName: r.roleName,
    isSystem: r.isSystem,
    description: r.description ?? "",
    shortCode: r.shortCode ?? r.roleCode.slice(0, 2),
    badgeNote: r.badgeNote ?? "",
    permissionIds: r.rolePermissions.map((p) => p.permissionId).sort((a, b) => a - b),
    _count: { userRoles: r._count.userRoles },
  }));
}

/** Đặt lại quyền của 4 vai trò hệ thống theo `domain/permissions.ts`. Dùng cả cho seed. */
export async function resetRoleMatrix(db: Pick<typeof prisma, "role" | "permission" | "rolePermission"> = prisma) {
  const permissions = await db.permission.findMany();
  const idOf = new Map(permissions.map((p) => [p.permissionCode, p.id]));
  const roles = await db.role.findMany({ where: { roleCode: { in: Object.keys(DEFAULT_ROLE_PERMISSIONS) } } });
  for (const role of roles) {
    const codes = DEFAULT_ROLE_PERMISSIONS[role.roleCode as SystemRole];
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({
      data: codes.map((c) => idOf.get(c)).filter((id): id is number => !!id).map((permissionId) => ({ roleId: role.id, permissionId })),
    });
  }
}

export const rbacRoutes: Route[] = [
  {
    method: "GET",
    path: "/rbac/roles",
    permission: "ROLE_MANAGE",
    handler: async () => ok(await listRoles()),
  },
  {
    method: "GET",
    path: "/rbac/permissions",
    permission: "ROLE_MANAGE",
    handler: async () => {
      const rows = await prisma.permission.findMany({ orderBy: { id: "asc" } });
      const order = new Map(ALL_PERMISSIONS.map((c, i) => [c as string, i]));
      rows.sort((a, b) => (order.get(a.permissionCode) ?? 999) - (order.get(b.permissionCode) ?? 999));
      const grouped: Record<string, unknown[]> = {};
      for (const p of rows) {
        (grouped[p.module] ??= []).push({
          id: p.id,
          permissionCode: p.permissionCode,
          permissionName: p.permissionName,
          module: p.module,
          moduleTitle: PERMISSION_MODULE_TITLES[p.module as PermissionModule] ?? p.module,
          immutableForRoles: ADMIN_LOCKED_PERMISSIONS.includes(p.permissionCode as PermissionCode) ? ["ADMIN"] : undefined,
        });
      }
      return ok(grouped);
    },
  },
  {
    method: "PUT",
    path: "/rbac/roles/:roleId/permissions",
    permission: "ROLE_MANAGE",
    handler: async ({ params, body, user, ip }) => {
      const input = parseBody(updateSchema, body);
      const role = await prisma.role.findUnique({
        where: { id: Number(params.roleId) || -1 },
        include: { rolePermissions: true },
      });
      if (!role) throw notFound("ROLE_NOT_FOUND", "Không tìm thấy vai trò");
      const permissions = await prisma.permission.findMany();
      const ids = [...new Set(input.permissionIds)];
      if (ids.some((id) => !permissions.some((p) => p.id === id))) {
        throw new HttpError(400, "PERMISSION_NOT_FOUND", "Có quyền không tồn tại trong hệ thống");
      }
      if (role.roleCode === "ADMIN") {
        const lockedIds = permissions.filter((p) => ADMIN_LOCKED_PERMISSIONS.includes(p.permissionCode as PermissionCode)).map((p) => p.id);
        if (lockedIds.some((id) => !ids.includes(id))) {
          throw new HttpError(422, "AUTH_ADMIN_PERMISSION_REQUIRED", "Không được bỏ quyền quản trị của ADMIN");
        }
      }
      const before = role.rolePermissions.map((p) => p.permissionId);
      const codeOf = (id: number) => permissions.find((p) => p.id === id)?.permissionCode ?? String(id);
      await prisma.$transaction(async (tx) => {
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
        await tx.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: role.id, permissionId })) });
        await writeAudit(tx, user, {
          action: "UPDATE_ROLE_PERMISSIONS",
          module: "ROLE",
          entityType: "ROLE",
          entityId: role.id,
          details: {
            before: { role: role.roleCode, totalPermissions: before.length },
            after: {
              role: role.roleCode,
              totalPermissions: ids.length,
              added: ids.filter((id) => !before.includes(id)).map(codeOf).join(", "),
              removed: before.filter((id) => !ids.includes(id)).map(codeOf).join(", "),
            },
          },
        }, ip);
      });
      return ok({ roleId: role.id, totalPermissions: ids.length }, "Cập nhật quyền hạn cho vai trò thành công");
    },
  },
  {
    method: "POST",
    path: "/rbac/roles/reset-default",
    permission: "ROLE_MANAGE",
    handler: async ({ user, ip }) => {
      await prisma.$transaction(async (tx) => {
        await resetRoleMatrix(tx);
        await writeAudit(tx, user, {
          action: "RESET_ROLE_MATRIX",
          module: "ROLE",
          entityType: "ROLE",
          details: { note: "Khôi phục ma trận phân quyền mặc định" },
        }, ip);
      });
      return ok(await listRoles(), "Đã khôi phục ma trận phân quyền mặc định");
    },
  },
];
