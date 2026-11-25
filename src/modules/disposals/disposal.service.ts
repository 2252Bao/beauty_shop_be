import { Prisma } from "@prisma/client";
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
  async list(query: { status?: string; fromDate?: string; toDate?: string; page: number; pageSize: number }) {
    const where: Prisma.DisposalRequestWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...((query.fromDate || query.toDate)
        ? {
            createdAt: {
              ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
              ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };
    const [items, totalItems] = await Promise.all([
      prisma.disposalRequest.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          requester: { select: { fullName: true } },
          approver: { select: { fullName: true } },
          _count: { select: { details: true } },
        },
      }),
      prisma.disposalRequest.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        disposalCode: item.disposalCode,
        status: item.status,
        reasonCode: item.reasonCode,
        reason: item.reason,
        requestedByName: item.requester.fullName,
        approvedByName: item.approver?.fullName ?? null,
        approvedAt: item.approvedAt,
        createdAt: item.createdAt,
        detailCount: item._count.details,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async getDetail(disposalCode: string) {
    const disposal = await prisma.disposalRequest.findUnique({
      where: { disposalCode },
      include: {
        requester: { select: { fullName: true } },
        approver: { select: { fullName: true } },
        details: {
          include: {
            batch: {
              include: { product: { select: { sku: true, productName: true } } },
              select: { lotCode: true, costPrice: true },
            },
          },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!disposal) throw new AppError(404, "STK_DISPOSAL_NOT_FOUND", "Không tìm thấy phiếu xuất hủy");
    return {
      disposalCode: disposal.disposalCode,
      status: disposal.status,
      reasonCode: disposal.reasonCode,
      reason: disposal.reason,
      requestedByName: disposal.requester.fullName,
      approvedByName: disposal.approver?.fullName ?? null,
      approvedAt: disposal.approvedAt,
      rejectReason: disposal.rejectReason,
      createdAt: disposal.createdAt,
      items: disposal.details.map((detail) => ({
        batchId: detail.batchId,
        sku: detail.batch.product.sku,
        productName: detail.batch.product.productName,
        lotCode: detail.batch.lotCode,
        quantity: detail.quantity,
        unitCost: detail.unitCost?.toNumber() ?? detail.batch.costPrice.toNumber(),
        itemReason: detail.itemReason,
      })),
    };
  }

  async getDisposalForExport(disposalCode: string) {
    const disposal = await prisma.disposalRequest.findUnique({
      where: { disposalCode },
      include: {
        details: {
          include: {
            batch: {
              include: { product: { select: { sku: true, productName: true } } },
            },
          },
        },
      },
    });
    if (!disposal) throw new AppError(404, "STK_DISPOSAL_NOT_FOUND", "Không tìm thấy phiếu xuất hủy");
    return disposal;
  }

  // ───────── UC-STK-06: Lập đề nghị xuất hủy hàng ─────────
  async createDisposal(input: CreateDisposalInput, ctx: AuditContext) {
    const quantitiesByBatch = new Map<number, number>();
    for (const item of input.items) {
      quantitiesByBatch.set(
        item.batchId,
        (quantitiesByBatch.get(item.batchId) ?? 0) + item.quantity,
      );
    }

    const disposalCode = await generateDisposalCode();

    const result = await prisma.$transaction(async (tx) => {
      for (const [batchId, quantity] of quantitiesByBatch) {
        const batch = await tx.batch.findUnique({ where: { id: batchId } });
        if (!batch) {
          throw new AppError(404, "STK_BATCH_NOT_FOUND", `Không tìm thấy lô hàng batchId=${batchId}`);
        }
        if (quantity > batch.onHandQty - batch.blockedQty) {
          throw new AppError(422, "STK_DISPOSAL_QTY_EXCEEDED", "Số lượng hủy vượt quá tồn khả dụng");
        }
      }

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
      for (const [batchId, quantity] of quantitiesByBatch) {
        await tx.batch.update({
          where: { id: batchId },
          data: { blockedQty: { increment: quantity } },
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
    }, { isolationLevel: "Serializable" });

    return { disposalCode: result.disposalCode, status: result.status };
  }

  // ───────── UC-STK-07: Duyệt xuất hủy hàng ─────────
  async approveDisposal(disposalCode: string, ctx: AuditContext) {
    const result = await prisma.$transaction(async (tx) => {
      const disposal = await tx.disposalRequest.findUnique({
        where: { disposalCode },
        include: { details: true },
      });
      if (!disposal) {
        throw new AppError(404, "STK_DISPOSAL_NOT_FOUND", "Không tìm thấy phiếu xuất hủy");
      }

      const claimed = await tx.disposalRequest.updateMany({
        where: { id: disposal.id, status: "WAITING_APPROVAL" },
        data: {
          status: "COMPLETED",
          approvedBy: ctx.userId,
          approvedAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new AppError(
          409,
          "STK_DISPOSAL_ALREADY_PROCESSED",
          "Phiếu xuất hủy đã được duyệt hoặc từ chối trước đó",
        );
      }

      for (const detail of disposal.details) {
        // Trừ on_hand_qty và giải phóng blocked_qty
        const current = await tx.batch.findUnique({ where: { id: detail.batchId } });
        if (!current) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô xuất hủy");
        if (current.warehouseQuantity < detail.quantity) {
          throw new AppError(422, "STK_DISPOSAL_LOCATION_INVALID", "Xuất hủy không được lấy vượt quá tồn kho");
        }
        const batch = await tx.batch.update({
          where: { id: detail.batchId },
          data: {
            onHandQty: { decrement: detail.quantity },
            warehouseQuantity: { decrement: detail.quantity },
            blockedQty: { decrement: detail.blockedAddedQty },
          },
        });
        await tx.displayStock.updateMany({
          where: { batchId: detail.batchId, quantity: { gt: batch.onHandQty } },
          data: { quantity: batch.onHandQty },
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

      await writeAudit(tx, ctx, {
        action: "APPROVE_DISPOSAL",
        module: "DISPOSAL",
        entityType: "DisposalRequest",
        entityId: disposal.id,
        details: { disposalCode },
      });

      return { disposalCode: disposal.disposalCode, status: "COMPLETED" };
    }, { isolationLevel: "Serializable" });

    return { disposalCode: result.disposalCode, status: result.status };
  }
}
