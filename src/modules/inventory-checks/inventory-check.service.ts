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
  async getCheckForExport(checkCode: string) {
    const check = await prisma.inventoryCheck.findUnique({
      where: { checkCode },
      include: { details: { orderBy: { id: "asc" } } },
    });
    if (!check) throw new AppError(404, "STK_CHECK_NOT_FOUND", "Không tìm thấy phiếu kiểm kho");
    return check;
  }

  // ───────── UC-STK-04: Lập phiếu kiểm kho ─────────
  async createInventoryCheck(input: CreateInventoryCheckInput, ctx: AuditContext) {
    // Kiểm tra xem có phiếu kiểm cùng scope đang IN_PROGRESS không
    const existing = await prisma.inventoryCheck.findFirst({
      where: { scopeNote: input.scope, checkType: input.checkType, status: "IN_PROGRESS" },
    });
    if (existing) {
      throw new AppError(409, "STK_CHECK_SCOPE_OVERLAP", "Phạm vi đang có phiên kiểm khác chưa hoàn tất");
    }

    const checkCode = await generateCheckCode();
    const snapshotAt = new Date();
    if (input.assignedToId) {
      const assignee = await prisma.user.findUnique({
        where: { id: input.assignedToId },
        select: { id: true, status: true },
      });
      if (!assignee || assignee.status !== "ACTIVE") {
        throw new AppError(422, "STK_CHECK_ASSIGNEE_INVALID", "Người được giao kiểm kê không hợp lệ");
      }
    }

    let detailRows: Array<{ batchId: number | null; productId: number | null; snapshotQty: number }>;
    let lockedBatchIds: number[] = [];
    if (input.checkType === "WAREHOUSE") {
      const batches = await prisma.batch.findMany({
        where: { warehouseQuantity: { gt: 0 } },
        select: { id: true, warehouseQuantity: true },
      });
      detailRows = batches.map((batch) => ({
        batchId: batch.id,
        productId: null,
        snapshotQty: batch.warehouseQuantity,
      }));
      lockedBatchIds = detailRows.flatMap((detail) => detail.batchId ? [detail.batchId] : []);
    } else {
      const batches = await prisma.batch.findMany({
        where: { onHandQty: { gt: 0 } },
        select: { productId: true, onHandQty: true, warehouseQuantity: true },
      });
      const displayByProduct = new Map<number, number>();
      for (const batch of batches) {
        const displayQty = batch.onHandQty - batch.warehouseQuantity;
        if (displayQty > 0) displayByProduct.set(batch.productId, (displayByProduct.get(batch.productId) ?? 0) + displayQty);
      }
      detailRows = [...displayByProduct].map(([productId, snapshotQty]) => ({
        batchId: null,
        productId,
        snapshotQty,
      }));
      const lockedBatches = await prisma.batch.findMany({
        where: { productId: { in: detailRows.flatMap((detail) => detail.productId ? [detail.productId] : []) }, onHandQty: { gt: 0 } },
        select: { id: true },
      });
      lockedBatchIds = lockedBatches.map((batch) => batch.id);
    }

    const result = await prisma.$transaction(async (tx) => {
      const check = await tx.inventoryCheck.create({
        data: {
          checkCode,
          checkType: input.checkType,
          scopeNote: input.scope,
          scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
          assignedToId: input.assignedToId ?? null,
          status: "IN_PROGRESS",
          snapshotAt,
          createdBy: ctx.userId,
          details: { create: detailRows },
          lockedBatches: { connect: lockedBatchIds.map((id) => ({ id })) },
        },
        include: {
          details: { select: { batchId: true, productId: true, snapshotQty: true } },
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
        productId: d.productId,
        snapshotQty: d.snapshotQty,
      })),
    };
  }

  async submitCount(
    checkCode: string,
    items: Array<{ batchId?: number; productId?: number; countedQty: number; note?: string }>,
    ctx: AuditContext,
  ) {
    const check = await prisma.inventoryCheck.findUnique({
      where: { checkCode },
      include: { details: true },
    });
    if (!check) throw new AppError(404, "STK_CHECK_NOT_FOUND", "Không tìm thấy phiếu kiểm kho");
    if (check.status !== "IN_PROGRESS") {
      throw new AppError(409, "STK_CHECK_ALREADY_PROCESSED", "Phiếu đã được xử lý");
    }

    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const detail = check.details.find((row) =>
          check.checkType === "WAREHOUSE"
            ? row.batchId === item.batchId
            : row.productId === item.productId,
        );
        if (!detail) throw new AppError(422, "STK_CHECK_ITEM_INVALID", "Dòng kiểm kê không thuộc phạm vi phiếu");
        await tx.inventoryCheckDetail.update({
          where: { id: detail.id },
          data: {
            countedQty: item.countedQty,
            differenceQty: item.countedQty - detail.snapshotQty,
            note: item.note ?? detail.note,
          },
        });
      }
      await writeAudit(tx, ctx, {
        action: "SUBMIT_INVENTORY_CHECK_COUNT",
        module: "INVENTORY_CHECK",
        entityType: "InventoryCheck",
        entityId: check.id,
        details: { checkCode, lines: items.length },
      });
    });

    return { checkCode, status: check.status, submittedLines: items.length };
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

    const result = await prisma.$transaction(async (tx) => {
      for (const detail of check.details) {
        if (detail.countedQty === null) continue;
        const diff = detail.countedQty - detail.snapshotQty;
        if (diff === 0) continue;

        if (check.checkType === "WAREHOUSE") {
          if (!detail.batchId) throw new AppError(422, "STK_CHECK_ITEM_INVALID", "Kiểm kho phải có mã lô");
          const batch = await tx.batch.findUnique({ where: { id: detail.batchId } });
          if (!batch) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô kiểm kê");
          const nextWarehouse = batch.warehouseQuantity + diff;
          const nextOnHand = batch.onHandQty + diff;
          if (nextWarehouse < 0 || nextOnHand < nextWarehouse || nextOnHand < batch.blockedQty) {
            throw new AppError(422, "STK_ADJUSTMENT_INVALID", "Điều chỉnh kho gây tồn âm hoặc vượt quá ràng buộc");
          }
          const updated = await tx.batch.update({
            where: { id: batch.id },
            data: { onHandQty: nextOnHand, warehouseQuantity: nextWarehouse },
          });
          await tx.stockMovement.create({
            data: {
              batchId: batch.id,
              referenceType: "INVENTORY_CHECK",
              referenceId: check.id,
              quantityChange: diff,
              balanceAfter: updated.onHandQty,
              reason: `Kiểm kê kho ${checkCode}`,
              createdBy: ctx.userId,
            },
          });
        } else if (detail.batchId) {
          const batch = await tx.batch.findUnique({ where: { id: detail.batchId } });
          if (!batch) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô kiểm kê");
          const displayQty = batch.onHandQty - batch.warehouseQuantity;
          const nextOnHand = diff > 0 ? batch.onHandQty + diff : batch.onHandQty - -diff;
          if (diff < 0 && displayQty < -diff) {
            throw new AppError(422, "STK_ADJUSTMENT_INVALID", "Số lượng trưng bày điều chỉnh không được âm");
          }
          if (nextOnHand < batch.warehouseQuantity || nextOnHand < batch.blockedQty) {
            throw new AppError(422, "STK_ADJUSTMENT_INVALID", "Điều chỉnh kệ gây tồn âm");
          }
          const updated = await tx.batch.update({ where: { id: batch.id }, data: { onHandQty: nextOnHand } });
          await tx.stockMovement.create({
            data: {
              batchId: batch.id,
              referenceType: "INVENTORY_CHECK",
              referenceId: check.id,
              quantityChange: diff,
              balanceAfter: updated.onHandQty,
              reason: `Kiểm kê kệ ${checkCode}`,
              createdBy: ctx.userId,
            },
          });
        } else {
          if (!detail.productId) throw new AppError(422, "STK_CHECK_ITEM_INVALID", "Kiểm kê kệ phải có mã sản phẩm");
          if (diff > 0) {
            const batch = await tx.batch.findFirst({
              where: { productId: detail.productId, expDate: { gte: new Date() }, onHandQty: { gt: 0 } },
              orderBy: [{ expDate: "asc" }, { id: "asc" }],
            });
            if (!batch) throw new AppError(422, "STK_ADJUSTMENT_INVALID", "Không có lô hợp lệ để tăng tồn kệ");
            const updated = await tx.batch.update({ where: { id: batch.id }, data: { onHandQty: { increment: diff } } });
            await tx.stockMovement.create({
              data: { batchId: batch.id, referenceType: "INVENTORY_CHECK", referenceId: check.id, quantityChange: diff, balanceAfter: updated.onHandQty, reason: `Kiểm kê kệ ${checkCode}`, createdBy: ctx.userId },
            });
          } else {
            let remaining = -diff;
            const batches = await tx.batch.findMany({
              where: { productId: detail.productId, onHandQty: { gt: 0 } },
              orderBy: [{ expDate: "asc" }, { id: "asc" }],
            });
            for (const batch of batches) {
              if (remaining === 0) break;
              const displayQty = batch.onHandQty - batch.warehouseQuantity;
              const allocated = Math.min(displayQty, remaining);
              if (allocated <= 0) continue;
              const updated = await tx.batch.update({ where: { id: batch.id }, data: { onHandQty: { decrement: allocated } } });
              remaining -= allocated;
              await tx.stockMovement.create({
                data: { batchId: batch.id, referenceType: "INVENTORY_CHECK", referenceId: check.id, quantityChange: -allocated, balanceAfter: updated.onHandQty, reason: `Kiểm kê kệ ${checkCode}`, createdBy: ctx.userId },
              });
            }
            if (remaining > 0) throw new AppError(422, "STK_ADJUSTMENT_INVALID", "Số lượng kệ điều chỉnh giảm vượt quá tồn trưng bày");
          }
        }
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
