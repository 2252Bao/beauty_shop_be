import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";

export class DisplayStockService {
  async list() {
    const rows = await prisma.batch.findMany({
      where: { onHandQty: { gt: 0 } },
      orderBy: [{ expDate: "asc" }, { id: "asc" }],
      select: {
        id: true,
        lotCode: true,
        onHandQty: true,
        warehouseQuantity: true,
        expDate: true,
        product: { select: { sku: true, productName: true, barcode: true } },
      },
    });

    return {
      items: rows.map((row) => ({
        batchId: row.id,
        sku: row.product.sku,
        productName: row.product.productName,
        barcode: row.product.barcode,
        lotCode: row.lotCode,
        totalQuantity: row.onHandQty,
        warehouseQuantity: row.warehouseQuantity,
        displayQuantity: row.onHandQty - row.warehouseQuantity,
        expDate: row.expDate,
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
    if (!batch) throw new AppError(404, "STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
    if (quantity > batch.onHandQty) {
      throw new AppError(422, "STK_DISPLAY_QTY_EXCEEDED", "Số lượng trưng bày không được vượt quá tồn lô");
    }

    const updated = await prisma.batch.update({
      where: { id: batchId },
      data: { warehouseQuantity: batch.onHandQty - quantity },
    });

    return {
      batchId,
      sku: batch.product.sku,
      productName: batch.product.productName,
      lotCode: batch.lotCode,
      totalQuantity: updated.onHandQty,
      warehouseQuantity: updated.warehouseQuantity,
      displayQuantity: updated.onHandQty - updated.warehouseQuantity,
    };
  }
}
