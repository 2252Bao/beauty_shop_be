import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { endOfDayVN, startOfDayVN } from "../../utils/date";
import type { ListAuditLogsQuery } from "./audit-log.schema";

/** `details` lưu dạng chuỗi JSON (DATABASE.md); trả ra đối tượng, nếu không phải JSON hợp lệ thì trả nguyên chuỗi. */
function parseDetails(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

const userSelect = { select: { username: true, fullName: true } } as const;

export class AuditLogService {
  async getAuditLogs(query: ListAuditLogsQuery) {
    const { page, pageSize } = query;
    if (query.from && query.to && query.from > query.to) {
      throw new AppError(422, "AUDIT_DATE_RANGE_INVALID", "Ngày bắt đầu không được lớn hơn ngày kết thúc");
    }

    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: { equals: query.action, mode: "insensitive" } } : {}),
      ...(query.module ? { module: { equals: query.module, mode: "insensitive" } } : {}),
      ...(query.entityType ? { entityType: { equals: query.entityType, mode: "insensitive" } } : {}),
      ...(query.entityId !== undefined ? { entityId: query.entityId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: startOfDayVN(query.from) } : {}),
              ...(query.to ? { lte: endOfDayVN(query.to) } : {}),
            },
          }
        : {}),
      ...(query.keyword
        ? {
            user: {
              OR: [
                { username: { contains: query.keyword, mode: "insensitive" } },
                { fullName: { contains: query.keyword, mode: "insensitive" } },
              ],
            },
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: userSelect },
      }),
      prisma.auditLog.count({ where }),
    ]);

    // id và entityId là BigInt, JSON không tự serialize được → đổi sang number.
    // Danh sách không kèm `details` (có thể dài); xem chi tiết từng dòng qua GET /audit-logs/{logId}.
    const items = rows.map((r) => ({
      logId: Number(r.id),
      action: r.action,
      module: r.module,
      entityType: r.entityType,
      entityId: r.entityId === null ? null : Number(r.entityId),
      ipAddress: r.ipAddress,
      createdAt: r.createdAt,
      user: r.user, // null = hệ thống tự thực hiện (ví dụ tự nâng hạng thẻ)
      hasDetails: r.details !== null,
    }));
    return { items, page, pageSize, totalItems };
  }

  async getAuditLogById(logId: number) {
    const r = await prisma.auditLog.findUnique({ where: { id: BigInt(logId) }, include: { user: userSelect } });
    if (!r) throw new AppError(404, "AUDIT_NOT_FOUND", "Không tìm thấy nhật ký thao tác");
    return {
      logId: Number(r.id),
      action: r.action,
      module: r.module,
      entityType: r.entityType,
      entityId: r.entityId === null ? null : Number(r.entityId),
      ipAddress: r.ipAddress,
      createdAt: r.createdAt,
      user: r.user,
      details: parseDetails(r.details), // dữ liệu trước / sau khi thay đổi
    };
  }

  /** Các giá trị đang có để giao diện dựng bộ lọc (dropdown). */
  async getFilterOptions() {
    const [actions, modules, entityTypes] = await Promise.all([
      prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
      prisma.auditLog.findMany({ distinct: ["module"], select: { module: true }, orderBy: { module: "asc" } }),
      prisma.auditLog.findMany({
        distinct: ["entityType"],
        where: { entityType: { not: null } },
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
    ]);
    return {
      actions: actions.map((a) => a.action),
      modules: modules.map((m) => m.module),
      entityTypes: entityTypes.map((e) => e.entityType).filter((e): e is string => e !== null),
    };
  }
}
