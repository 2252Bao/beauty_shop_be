import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";

export class DisplayStockService {
  async list() {
    const rows = await prisma.displayStock.findMany({
      orderBy: [{ batchId: "asc" }],
      include: {
        batch: {
          select: {
            lotCode: true,
            onHandQty: true,
            expDate: true,
            product: {
              select: { sku: true, productName: true, barcode: true },
            },
          },
        },
      },
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        batchId: row.batchId,
        sku: row.batch.product.sku,
        productName: row.batch.product.productName,
        barcode: row.batch.product.barcode,
        lotCode: row.batch.lotCode,
        quantity: row.quantity,
        onHandQty: row.batch.onHandQty,
        expDate: row.batch.expDate,
        updatedAt: row.updatedAt,
      })),
    };
  }

  async update(batchId: number, quantity: number) {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      select: {
        id: true,
        onHandQty: true,
        lotCode: true,
        product: { select: { sku: true, productName: true } },
      },
    });
    if (!batch) {
      throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
    }
    if (quantity > batch.onHandQty) {
      throw new AppError(
        422,
        "STK_DISPLAY_QTY_EXCEEDED",
        "Số lượng trưng bày không được vượt quá tồn lô",
      );
    }

    const row = await prisma.displayStock.upsert({
      where: { batchId },
      create: { batchId, quantity },
      update: { quantity },
    });

    return {
      id: row.id,
      batchId,
      sku: batch.product.sku,
      productName: batch.product.productName,
      lotCode: batch.lotCode,
      quantity: row.quantity,
      onHandQty: batch.onHandQty,
      updatedAt: row.updatedAt,
    };
  }
}
