import type { Prisma } from "@prisma/client";

export interface AuditContext {
  userId: number;
  ip?: string;
}

interface AuditEntry {
  action: string;
  module: string;
  entityType?: string;
  entityId?: number;
  details?: unknown;
}

/** Ghi AUDIT_LOGS. Truyền `tx` để ghi cùng transaction với nghiệp vụ. details lưu dạng chuỗi JSON. */
export async function writeAudit(db: Prisma.TransactionClient, ctx: AuditContext, entry: AuditEntry) {
  await db.auditLog.create({
    data: {
      userId: ctx.userId,
      ipAddress: ctx.ip ?? null,
      action: entry.action,
      module: entry.module,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details === undefined ? null : JSON.stringify(entry.details),
    },
  });
}
