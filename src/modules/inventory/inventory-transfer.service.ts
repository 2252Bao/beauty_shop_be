import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";

type TransferDirection = "WAREHOUSE_TO_DISPLAY" | "DISPLAY_TO_WAREHOUSE";

export class InventoryTransferService {
  async list(query: { direction?: TransferDirection; fromDate?: string; toDate?: string; page: number; pageSize: number }) {
    const where: Prisma.TransferNoteWhereInput = {
      ...(query.direction ? { direction: query.direction } : {}),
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
      prisma.transferNote.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          creator: { select: { fullName: true } },
          _count: { select: { items: true } },
        },
      }),
      prisma.transferNote.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        transferCode: item.transferCode,
        direction: item.direction,
        status: item.status,
        note: item.note,
        createdByName: item.creator.fullName,
        createdAt: item.createdAt,
        itemCount: item._count.items,
      })),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
    };
  }

  async getDetail(transferCode: string) {
    const transfer = await prisma.transferNote.findUnique({
      where: { transferCode },
      include: {
        creator: { select: { fullName: true } },
        items: {
          orderBy: { id: "asc" },
          include: {
            product: { select: { sku: true, productName: true } },
            batch: { select: { lotCode: true } },
          },
        },
      },
    });
    if (!transfer) throw new AppError(404, "STK_TRANSFER_NOT_FOUND", "Không tìm thấy phiếu điều chuyển");
    return {
      transferCode: transfer.transferCode,
      direction: transfer.direction,
      status: transfer.status,
      note: transfer.note,
      createdByName: transfer.creator.fullName,
      createdAt: transfer.createdAt,
      items: transfer.items.map((item) => ({
        productId: item.productId,
        sku: item.product.sku,
        productName: item.product.productName,
        batchId: item.batchId,
        lotCode: item.batch.lotCode,
        quantity: item.quantity,
      })),
    };
  }

  async suggest(productId: number, quantity: number, direction: TransferDirection) {
    const batches = await prisma.batch.findMany({
      where: {
        productId,
        expDate: { gte: new Date() },
        lockedByCheckId: null,
        onHandQty: { gt: 0 },
      },
      orderBy: [{ expDate: "asc" }, { id: "asc" }],
    });

    let remaining = quantity;
    const allocations: Array<{ batchId: number; lotCode: string; quantity: number }> = [];
    for (const batch of batches) {
      if (remaining === 0) break;
      const available = direction === "WAREHOUSE_TO_DISPLAY"
        ? batch.warehouseQuantity - batch.blockedQty
        : batch.onHandQty - batch.warehouseQuantity - batch.blockedQty;
      if (available <= 0) continue;
      const allocated = Math.min(available, remaining);
      allocations.push({ batchId: batch.id, lotCode: batch.lotCode, quantity: allocated });
      remaining -= allocated;
    }
    if (remaining > 0) {
      throw new AppError(422, "STK_TRANSFER_INSUFFICIENT", "Vị trí nguồn không đủ số lượng để điều chuyển");
    }
    return { allocations };
  }

  async create(input: {
    direction: TransferDirection;
    note?: string;
    items: Array<{ productId: number; batchId?: number; quantity: number }>;
  }, ctx: AuditContext) {
    return prisma.$transaction(async (tx) => {
      const transferCode = await this.nextTransferCode(tx);
      const allocations: Array<{ productId: number; batchId: number; quantity: number }> = [];

      for (const item of input.items) {
        if (item.batchId) {
          const batch = await tx.batch.findUnique({ where: { id: item.batchId } });
          if (!batch) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
          if (batch.productId !== item.productId) {
            throw new AppError(422, "STK_TRANSFER_PRODUCT_MISMATCH", "Lô hàng không thuộc sản phẩm đã chọn");
          }
          allocations.push({ productId: item.productId, batchId: batch.id, quantity: item.quantity });
          continue;
        }

        const suggested = await this.suggestInTx(tx, item.productId, item.quantity, input.direction);
        allocations.push(...suggested.map((row) => ({
          productId: item.productId,
          batchId: row.batchId,
          quantity: row.quantity,
        })));
      }

      for (const allocation of allocations) {
        const batch = await tx.batch.findUnique({ where: { id: allocation.batchId } });
        if (!batch) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
        if (batch.lockedByCheckId !== null) {
          throw new AppError(409, "STK_BATCH_LOCKED", "Lô hàng đang bị khóa kiểm kê");
        }

        if (input.direction === "WAREHOUSE_TO_DISPLAY") {
          const available = batch.warehouseQuantity - batch.blockedQty;
          if (available < allocation.quantity) {
            throw new AppError(422, "STK_TRANSFER_INSUFFICIENT", "Kho không đủ số lượng để điều chuyển sang kệ");
          }
          await tx.batch.update({
            where: { id: batch.id },
            data: { warehouseQuantity: { decrement: allocation.quantity } },
          });
        } else {
          const displayQuantity = batch.onHandQty - batch.warehouseQuantity;
          if (displayQuantity - batch.blockedQty < allocation.quantity) {
            throw new AppError(422, "STK_TRANSFER_INSUFFICIENT", "Kệ trưng bày không đủ số lượng để điều chuyển về kho");
          }
          await tx.batch.update({
            where: { id: batch.id },
            data: { warehouseQuantity: { increment: allocation.quantity } },
          });
        }

        await tx.stockMovement.create({
          data: {
            batchId: batch.id,
            referenceType: "TRANSFER",
            referenceId: BigInt(0),
            quantityChange: 0,
            balanceAfter: batch.onHandQty,
            reason: `${input.direction}: ${allocation.quantity} sản phẩm`,
            createdBy: ctx.userId,
          },
        });
      }

      const transfer = await tx.transferNote.create({
        data: {
          transferCode,
          direction: input.direction,
          note: input.note ?? null,
          createdBy: ctx.userId,
          items: { create: allocations },
        },
        include: {
          items: {
            include: { batch: { select: { lotCode: true } }, product: { select: { sku: true, productName: true } } },
            orderBy: { id: "asc" },
          },
        },
      });

      await writeAudit(tx, ctx, {
        action: "CREATE_INVENTORY_TRANSFER",
        module: "INVENTORY",
        entityType: "TRANSFER_NOTE",
        entityId: transfer.id,
        details: { transferCode, direction: input.direction, lines: allocations.length },
      });

      return {
        transferCode: transfer.transferCode,
        direction: transfer.direction,
        note: transfer.note,
        createdAt: transfer.createdAt,
        items: transfer.items.map((item) => ({
          sku: item.product.sku,
          productName: item.product.productName,
          batchId: item.batchId,
          lotCode: item.batch.lotCode,
          quantity: item.quantity,
        })),
      };
    });
  }

  private async nextTransferCode(tx: Prisma.TransactionClient) {
    const prefix = `TRF${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}`;
    const rows = await tx.transferNote.findMany({
      where: { transferCode: { startsWith: prefix } },
      select: { transferCode: true },
    });
    const max = rows.reduce((value, row) => Math.max(value, parseInt(row.transferCode.slice(prefix.length), 10) || 0), 0);
    return `${prefix}${String(max + 1).padStart(4, "0")}`;
  }

  private async suggestInTx(
    tx: Prisma.TransactionClient,
    productId: number,
    quantity: number,
    direction: TransferDirection,
  ) {
    const batches = await tx.batch.findMany({
      where: { productId, expDate: { gte: new Date() }, lockedByCheckId: null, onHandQty: { gt: 0 } },
      orderBy: [{ expDate: "asc" }, { id: "asc" }],
    });
    let remaining = quantity;
    const allocations: Array<{ batchId: number; quantity: number }> = [];
    for (const batch of batches) {
      if (remaining === 0) break;
      const available = direction === "WAREHOUSE_TO_DISPLAY"
        ? batch.warehouseQuantity - batch.blockedQty
        : batch.onHandQty - batch.warehouseQuantity - batch.blockedQty;
      if (available <= 0) continue;
      const allocated = Math.min(available, remaining);
      allocations.push({ batchId: batch.id, quantity: allocated });
      remaining -= allocated;
    }
    if (remaining > 0) throw new AppError(422, "STK_TRANSFER_INSUFFICIENT", "Vị trí nguồn không đủ số lượng để điều chuyển");
    return allocations;
  }
}
