import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateInventoryCheckInput } from "./inventory-check.schema";

/** Sinh mã phiếu kiểm kho: CHK + YYYYMMDD + sequence 3 chữ số */
async function generateCheckCode(): Promise<string> {
  const today = new Date();
  const prefix =
    "CHK" +
    today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, "0") +
    String(today.getDate()).padStart(2, "0");

  const count = await prisma.inventoryCheck.count({
    where: { checkCode: { startsWith: prefix } },
  });
  return `${prefix}${String(count + 1).padStart(3, "0")}`;
}

export class InventoryCheckService {
  // ───────── UC-STK-04: Lập phiếu kiểm kho ─────────
  async createInventoryCheck(input: CreateInventoryCheckInput, ctx: AuditContext) {
    // Kiểm tra xem có phiếu kiểm cùng scope đang IN_PROGRESS không
    const existing = await prisma.inventoryCheck.findFirst({
      where: { scopeNote: input.scope, status: "IN_PROGRESS" },
    });
    if (existing) {
      throw new AppError(409, "STK_CHECK_SCOPE_OVERLAP", "Phạm vi đang có phiên kiểm khác chưa hoàn tất");
    }

    const checkCode = await generateCheckCode();
    const snapshotAt = new Date();

    // Lấy tất cả lô hàng còn tồn (onHandQty > 0) để snapshot
    const batches = await prisma.batch.findMany({
      where: { onHandQty: { gt: 0 } },
      select: { id: true, onHandQty: true },
    });

    const result = await prisma.$transaction(async (tx) => {
      const check = await tx.inventoryCheck.create({
        data: {
          checkCode,
          scopeNote: input.scope,
          status: "IN_PROGRESS",
          snapshotAt,
          createdBy: ctx.userId,
          details: {
            create: batches.map((b) => ({
              batchId: b.id,
              snapshotQty: b.onHandQty,
            })),
          },
          lockedBatches: {
            connect: batches.map((b) => ({ id: b.id })),
          },
        },
        include: {
          details: { select: { batchId: true, snapshotQty: true } },
        },
      });

      await writeAudit(tx, ctx, {
        action: "CREATE_INVENTORY_CHECK",
        module: "INVENTORY_CHECK",
        entityType: "InventoryCheck",
        entityId: check.id,
        details: { checkCode, scope: input.scope },
      });

      return check;
    });

    return {
      checkCode: result.checkCode,
      status: result.status,
      snapshotAt: result.snapshotAt,
      items: result.details.map((d) => ({
        batchId: d.batchId,
        snapshotQty: d.snapshotQty,
      })),
    };
  }

  // ───────── UC-STK-05: Duyệt điều chỉnh sau kiểm kho ─────────
  async approveInventoryCheck(checkCode: string, ctx: AuditContext) {
    const check = await prisma.inventoryCheck.findUnique({
      where: { checkCode },
      include: { details: true },
    });
    if (!check) throw new AppError(404, "STK_CHECK_NOT_FOUND", "Không tìm thấy phiếu kiểm kho");

    if (check.status !== "IN_PROGRESS") {
      throw new AppError(409, "STK_CHECK_ALREADY_PROCESSED", "Phiếu đã được xử lý, không áp dụng lại");
    }

    // Kiểm tra điều chỉnh có gây tồn âm không
    for (const detail of check.details) {
      if (detail.countedQty === null) continue;
      const diff = detail.countedQty - detail.snapshotQty;
      if (diff < 0) {
        const batch = await prisma.batch.findUnique({ where: { id: detail.batchId } });
        if (!batch) continue;
        const newQty = batch.onHandQty + diff;
        if (newQty < 0 || newQty < batch.blockedQty) {
          throw new AppError(
            422,
            "STK_ADJUSTMENT_INVALID",
            "Điều chỉnh gây tồn âm hoặc ảnh hưởng lượng đã giữ/chặn"
          );
        }
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      // Áp dụng điều chỉnh tồn kho cho từng lô có countedQty
      for (const detail of check.details) {
        if (detail.countedQty === null) continue;
        const diff = detail.countedQty - detail.snapshotQty;
        if (diff === 0) continue;

        const batch = await tx.batch.update({
          where: { id: detail.batchId },
          data: { onHandQty: { increment: diff } },
        });
        if (diff < 0) {
          await tx.displayStock.updateMany({
            where: { batchId: detail.batchId, quantity: { gt: batch.onHandQty } },
            data: { quantity: batch.onHandQty },
          });
        }

        await tx.stockMovement.create({
          data: {
            batchId: detail.batchId,
            referenceType: "INVENTORY_CHECK",
            referenceId: check.id,
            quantityChange: diff,
            balanceAfter: batch.onHandQty,
            reason: `Điều chỉnh kiểm kho ${checkCode}`,
            createdBy: ctx.userId,
          },
        });
      }

      // Mở khóa các lô
      const updated = await tx.inventoryCheck.update({
        where: { checkCode },
        data: {
          status: "APPROVED",
          approvedBy: ctx.userId,
          approvedAt: new Date(),
          lockedBatches: { set: [] },
        },
      });

      await writeAudit(tx, ctx, {
        action: "APPROVE_INVENTORY_CHECK",
        module: "INVENTORY_CHECK",
        entityType: "InventoryCheck",
        entityId: check.id,
        details: { checkCode },
      });

      return updated;
    });

    return { checkCode: result.checkCode, status: result.status };
  }
}
