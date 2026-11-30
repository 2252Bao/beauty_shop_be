import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, ok, pageArgs } from "../core/http";
import type { Route } from "../core/router";
import { endOfDayVN, isoVN, startOfDayVN } from "../core/time";

function parseDetails(raw: string | null) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return { note: raw };
  }
}

export const auditLogRoutes: Route[] = [
  {
    method: "GET",
    path: "/audit-logs",
    permission: "AUDIT_LOG_VIEW",
    handler: async ({ query }) => {
      const userId = Number(query.get("userId")) || null;
      const action = filterOf(query, "action");
      const module = filterOf(query, "module");
      const fromDate = filterOf(query, "fromDate");
      const toDate = filterOf(query, "toDate");
      const kw = keywordOf(query);
      if (fromDate && toDate && fromDate > toDate) {
        throw new HttpError(422, "REP_INVALID_RANGE", "Từ ngày không được sau đến ngày");
      }
      const where: Prisma.AuditLogWhereInput = {
        ...(userId ? { userId } : {}),
        ...(action ? { action } : {}),
        ...(module ? { module } : {}),
        ...(fromDate || toDate ? {
          createdAt: { ...(fromDate ? { gte: startOfDayVN(fromDate) } : {}), ...(toDate ? { lte: endOfDayVN(toDate) } : {}) },
        } : {}),
        ...(kw ? {
          OR: [
            { entityType: { contains: kw, mode: "insensitive" } },
            { details: { contains: kw, mode: "insensitive" } },
            { user: { fullName: { contains: kw, mode: "insensitive" } } },
            ...(/^\d+$/.test(kw) ? [{ entityId: BigInt(kw) }] : []),
          ],
        } : {}),
      };
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems, users, actions] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: { user: { include: { userRoles: { include: { role: true } } } } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take,
        }),
        prisma.auditLog.count({ where }),
        prisma.user.findMany({ where: { auditLogs: { some: {} } }, select: { id: true, fullName: true } }),
        prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
      ]);
      const items = rows.map((l) => {
        const details = parseDetails(l.details);
        return {
          id: Number(l.id),
          userId: l.userId,
          userName: l.user?.fullName ?? "Hệ thống",
          roleCode: l.user?.userRoles[0]?.role.roleCode ?? "SYSTEM",
          action: l.action,
          module: l.module,
          entityType: l.entityType,
          entityId: l.entityId !== null ? String(l.entityId) : (details?.ref ?? null),
          details,
          ipAddress: l.ipAddress ?? "",
          createdAt: isoVN(l.createdAt),
        };
      });
      return ok({
        items,
        page,
        pageSize,
        totalItems,
        facets: {
          users: users.map((u) => ({ id: u.id, name: u.fullName })).sort((a, b) => a.name.localeCompare(b.name, "vi")),
          actions: actions.map((a) => a.action),
        },
      });
    },
  },
];
