import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateDisposalInput } from "./disposal.schema";

/** Sinh mã phiếu xuất hủy: DISP + YYYYMMDD + sequence 3 chữ số */
async function generateDisposalCode(): Promise<string> {
  const today = new Date();
  const prefix =
    "DISP" +
    today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, "0") +
    String(today.getDate()).padStart(2, "0");

  const count = await prisma.disposalRequest.count({
    where: { disposalCode: { startsWith: prefix } },
  });
  return `${prefix}${String(count + 1).padStart(3, "0")}`;
}

export class DisposalService {
  // ───────── UC-STK-06: Lập đề nghị xuất hủy hàng ─────────
  async createDisposal(input: CreateDisposalInput, ctx: AuditContext) {
    // Validate từng lô: tồn tại + số lượng không vượt khả dụng
    for (const item of input.items) {
      const batch = await prisma.batch.findUnique({ where: { id: item.batchId } });
      if (!batch) {
        throw new AppError(404, "STK_BATCH_NOT_FOUND", `Không tìm thấy lô hàng batchId=${item.batchId}`);
      }
      const available = batch.onHandQty - batch.blockedQty;
      if (item.quantity > available) {
        throw new AppError(422, "STK_DISPOSAL_QTY_EXCEEDED", "Số lượng hủy vượt quá tồn khả dụng");
      }
    }

    const disposalCode = await generateDisposalCode();

    const result = await prisma.$transaction(async (tx) => {
      const disposal = await tx.disposalRequest.create({
        data: {
          disposalCode,
          reason: input.reason,
          reasonCode: "MANUAL",
          status: "WAITING_APPROVAL",
          requestedBy: ctx.userId,
          details: {
            create: input.items.map((item) => ({
              batchId: item.batchId,
              quantity: item.quantity,
              blockedAddedQty: item.quantity,
              itemReason: item.itemReason ?? null,
            })),
          },
        },
      });

      // Giữ chỗ (tăng blockedQty) để tránh xuất bán trùng
      for (const item of input.items) {
        await tx.batch.update({
          where: { id: item.batchId },
          data: { blockedQty: { increment: item.quantity } },
        });
      }

      await writeAudit(tx, ctx, {
        action: "CREATE_DISPOSAL",
        module: "DISPOSAL",
        entityType: "DisposalRequest",
        entityId: disposal.id,
        details: { disposalCode, itemCount: input.items.length },
      });

      return disposal;
    });

    return { disposalCode: result.disposalCode, status: result.status };
  }

  // ───────── UC-STK-07: Duyệt xuất hủy hàng ─────────
  async approveDisposal(disposalCode: string, ctx: AuditContext) {
    const disposal = await prisma.disposalRequest.findUnique({
      where: { disposalCode },
      include: { details: true },
    });
    if (!disposal) throw new AppError(404, "STK_DISPOSAL_NOT_FOUND", "Không tìm thấy phiếu xuất hủy");

    if (disposal.status !== "WAITING_APPROVAL") {
      throw new AppError(
        409,
        "STK_DISPOSAL_ALREADY_PROCESSED",
        "Phiếu xuất hủy đã được duyệt hoặc từ chối trước đó"
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      for (const detail of disposal.details) {
        // Trừ on_hand_qty và giải phóng blocked_qty
        const batch = await tx.batch.update({
          where: { id: detail.batchId },
          data: {
            onHandQty: { decrement: detail.quantity },
            blockedQty: { decrement: detail.blockedAddedQty },
          },
        });

        // Ghi biến động âm vào StockMovement
        await tx.stockMovement.create({
          data: {
            batchId: detail.batchId,
            referenceType: "DISPOSAL",
            referenceId: disposal.id,
            quantityChange: -detail.quantity,
            balanceAfter: batch.onHandQty,
            reason: `Xuất hủy ${disposalCode}`,
            createdBy: ctx.userId,
          },
        });
      }

      const updated = await tx.disposalRequest.update({
        where: { disposalCode },
        data: {
          status: "COMPLETED",
          approvedBy: ctx.userId,
          approvedAt: new Date(),
        },
      });

      await writeAudit(tx, ctx, {
        action: "APPROVE_DISPOSAL",
        module: "DISPOSAL",
        entityType: "DisposalRequest",
        entityId: disposal.id,
        details: { disposalCode },
      });

      return updated;
    });

    return { disposalCode: result.disposalCode, status: result.status };
  }
}
