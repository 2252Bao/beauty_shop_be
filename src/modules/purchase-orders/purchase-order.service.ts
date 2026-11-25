import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import { dateOnly, endOfDayVN, parseDateOnly, startOfDayVN, todayVN } from "../../utils/date";
import type { ListPurchaseOrdersQuery, PurchaseOrderBody, PurchaseOrderItemInput } from "./purchase-order.schema";

type Tx = Prisma.TransactionClient;

const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

const poInclude = {
  supplier: { select: { supplierCode: true, supplierName: true } },
  creator: { select: { fullName: true } },
  details: {
    include: { product: { select: { sku: true, productName: true, unit: true } } },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.PurchaseOrderInclude;

type PoRow = Prisma.PurchaseOrderGetPayload<{ include: typeof poInclude }>;

/** Dữ liệu trả ra theo contract (sku, costPrice, tiền là số). Status giữ nguyên giá trị DB: DRAFT | COMPLETED | CANCELLED. */
const toDto = (po: PoRow) => ({
  poCode: po.poCode,
  status: po.status,
  supplierCode: po.supplier.supplierCode,
  supplierName: po.supplier.supplierName,
  supplierInvoiceNo: po.supplierInvoiceNo,
  note: po.note,
  totalAmount: Number(po.totalAmount),
  createdBy: po.creator.fullName,
  createdAt: po.createdAt,
  confirmedAt: po.confirmedAt,
  items: po.details.map((d) => ({
    sku: d.product.sku,
    productName: d.product.productName,
    unit: d.product.unit,
    lotCode: d.lotCode,
    mfgDate: d.mfgDate ? dateOnly(d.mfgDate) : null,
    expDate: dateOnly(d.expDate),
    quantity: d.quantity,
    costPrice: Number(d.unitCost),
    lineTotal: Number(d.lineTotal),
    batchId: d.batchId,
  })),
});

const isUniqueViolation = (e: unknown): boolean => (e as { code?: string } | null)?.code === "P2002";

const lineData = (l: PurchaseOrderItemInput, productId: number) => ({
  productId,
  lotCode: l.lotCode,
  mfgDate: l.mfgDate ? parseDateOnly(l.mfgDate) : null,
  expDate: parseDateOnly(l.expDate),
  quantity: l.quantity,
  unitCost: l.costPrice,
  lineTotal: new Prisma.Decimal(l.costPrice).mul(l.quantity),
});

const totalOf = (items: PurchaseOrderItemInput[]) =>
  items.reduce((sum, l) => sum.add(new Prisma.Decimal(l.costPrice).mul(l.quantity)), new Prisma.Decimal(0));

export class PurchaseOrderService {
  // ───────────────────────── Truy vấn ─────────────────────────

  async getPurchaseOrders(query: ListPurchaseOrdersQuery) {
    const { page, pageSize } = query;
    const where: Prisma.PurchaseOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.supplierCode ? { supplier: { supplierCode: query.supplierCode } } : {}),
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
            OR: [
              { poCode: { contains: query.keyword, mode: "insensitive" } },
              { supplierInvoiceNo: { contains: query.keyword, mode: "insensitive" } },
              { supplier: { supplierName: { contains: query.keyword, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { id: "desc" },
        include: {
          supplier: { select: { supplierCode: true, supplierName: true } },
          creator: { select: { fullName: true } },
          _count: { select: { details: true } },
        },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);

    const items = rows.map((r) => ({
      poCode: r.poCode,
      status: r.status,
      supplierCode: r.supplier.supplierCode,
      supplierName: r.supplier.supplierName,
      supplierInvoiceNo: r.supplierInvoiceNo,
      totalAmount: Number(r.totalAmount),
      itemCount: r._count.details,
      createdBy: r.creator.fullName,
      createdAt: r.createdAt,
      confirmedAt: r.confirmedAt,
    }));
    return { items, page, pageSize, totalItems };
  }

  private async loadDto(db: Tx, id: number) {
    return toDto(await db.purchaseOrder.findUniqueOrThrow({ where: { id }, include: poInclude }));
  }

  async getPurchaseOrderByCode(poCode: string) {
    const row = await prisma.purchaseOrder.findUnique({ where: { poCode }, include: poInclude });
    if (!row) throw new AppError(404, "STK_RECEIPT_NOT_FOUND", "Không tìm thấy phiếu nhập");
    return toDto(row);
  }

  // ───────────────────────── Kiểm tra dữ liệu ─────────────────────────

  /** NCC phải tồn tại và ACTIVE; mọi SKU phải tồn tại. Trả về id nội bộ để ghi DB. */
  private async resolveRefs(db: Tx, body: PurchaseOrderBody) {
    const supplier = await db.supplier.findUnique({ where: { supplierCode: body.supplierCode } });
    if (!supplier) throw new AppError(422, "STK_SUPPLIER_INVALID", "Nhà cung cấp không tồn tại", "supplierCode");
    if (supplier.status !== "ACTIVE") {
      throw new AppError(422, "STK_SUPPLIER_INVALID", "Nhà cung cấp đã ngừng hợp tác, không thể lập phiếu nhập", "supplierCode");
    }

    const skus = Array.from(new Set(body.items.map((i) => i.sku)));
    const products = await db.product.findMany({ where: { sku: { in: skus } }, select: { id: true, sku: true } });
    const idBySku = new Map(products.map((p) => [p.sku, p.id]));

    body.items.forEach((item, idx) => {
      if (!idBySku.has(item.sku)) {
        throw new AppError(422, "STK_PRODUCT_INVALID", `Dòng ${idx + 1}: SKU không tồn tại`, `items.${idx}.sku`);
      }
      if (item.mfgDate && item.mfgDate >= item.expDate) {
        throw new AppError(422, "STK_EXPIRY_INVALID", `Dòng ${idx + 1}: ngày sản xuất phải trước hạn dùng`, `items.${idx}.mfgDate`);
      }
    });
    return { supplierId: supplier.id, idBySku };
  }

  // ───────────────────────── Tạo / sửa phiếu ─────────────────────────

  /** PO + yyyymm + số thứ tự trong tháng, ví dụ PO20261001 (theo ví dụ của contract). */
  private async nextPoCode(tx: Tx) {
    const prefix = `PO${todayVN().slice(0, 7).replace("-", "")}`;
    const existing = await tx.purchaseOrder.findMany({ where: { poCode: { startsWith: prefix } }, select: { poCode: true } });
    const max = existing.reduce((m, r) => Math.max(m, parseInt(r.poCode.slice(prefix.length), 10) || 0), 0);
    return `${prefix}${String(max + 1).padStart(2, "0")}`;
  }

  /**
   * UC-STK-01. saveAsDraft = true: lưu nháp, KHÔNG đụng tồn kho.
   * saveAsDraft = false: tạo phiếu và ghi nhận nhập kho trong CÙNG một transaction.
   * Lỗi ở bất kỳ dòng nào thì hoàn tác tất cả, kể cả việc tạo phiếu: không để lại phiếu nháp rác.
   */
  async createPurchaseOrder(body: PurchaseOrderBody, ctx: AuditContext) {
    const { supplierId, idBySku } = await this.resolveRefs(prisma, body);

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          const po = await tx.purchaseOrder.create({
            data: {
              poCode: await this.nextPoCode(tx),
              supplierId,
              supplierInvoiceNo: body.supplierInvoiceNo ?? null,
              note: body.note ?? null,
              totalAmount: totalOf(body.items),
              status: "DRAFT",
              createdBy: ctx.userId,
              details: { create: body.items.map((i) => lineData(i, idBySku.get(i.sku)!)) },
            },
          });
          await writeAudit(tx, ctx, {
            action: "CREATE_PURCHASE_ORDER",
            module: "INVENTORY",
            entityType: "PURCHASE_ORDER",
            entityId: po.id,
            details: { poCode: po.poCode, supplierId, lines: body.items.length, saveAsDraft: body.saveAsDraft },
          });
          if (!body.saveAsDraft) await this.receiveInTx(tx, po.id, ctx);
          return this.loadDto(tx, po.id);
        }, TX_OPTIONS);
      } catch (error) {
        if (isUniqueViolation(error)) continue; // trùng mã phiếu do tạo đồng thời → sinh lại
        throw error;
      }
    }
    throw new AppError(409, "STK_RECEIPT_ALREADY_RECORDED", "Không tạo được mã phiếu nhập, vui lòng thử lại");
  }

  /** Thay toàn bộ nội dung phiếu nháp; saveAsDraft = false thì ghi nhận nhập kho luôn. */
  async updatePurchaseOrder(poCode: string, body: PurchaseOrderBody, ctx: AuditContext) {
    const po = await prisma.purchaseOrder.findUnique({ where: { poCode } });
    if (!po) throw new AppError(404, "STK_RECEIPT_NOT_FOUND", "Không tìm thấy phiếu nhập");
    if (po.status === "COMPLETED") {
      throw new AppError(409, "STK_RECEIPT_ALREADY_RECORDED", "Phiếu nhập đã được ghi nhận, không tăng tồn kho lần nữa");
    }
    if (po.status === "CANCELLED") throw new AppError(409, "STK_RECEIPT_CANCELLED", "Phiếu nhập đã bị hủy");

    const { supplierId, idBySku } = await this.resolveRefs(prisma, body);

    return prisma.$transaction(async (tx) => {
      // Chỉ phiếu còn là DRAFT mới sửa được; request song song sẽ bị chặn ở đây.
      const r = await tx.purchaseOrder.updateMany({
        where: { id: po.id, status: "DRAFT" },
        data: {
          supplierId,
          supplierInvoiceNo: body.supplierInvoiceNo ?? null,
          note: body.note ?? null,
          totalAmount: totalOf(body.items),
        },
      });
      if (r.count === 0) {
        throw new AppError(409, "STK_RECEIPT_ALREADY_RECORDED", "Phiếu nhập đã được ghi nhận, không tăng tồn kho lần nữa");
      }
      await tx.purchaseOrderDetail.deleteMany({ where: { poId: po.id } });
      await tx.purchaseOrderDetail.createMany({
        data: body.items.map((i) => ({ poId: po.id, ...lineData(i, idBySku.get(i.sku)!) })),
      });
      await writeAudit(tx, ctx, {
        action: "UPDATE_PURCHASE_ORDER",
        module: "INVENTORY",
        entityType: "PURCHASE_ORDER",
        entityId: po.id,
        details: { poCode, lines: body.items.length, saveAsDraft: body.saveAsDraft },
      });
      if (!body.saveAsDraft) await this.receiveInTx(tx, po.id, ctx);
      return this.loadDto(tx, po.id);
    }, TX_OPTIONS);
  }

  async cancelPurchaseOrder(poCode: string, ctx: AuditContext) {
    const po = await prisma.purchaseOrder.findUnique({ where: { poCode } });
    if (!po) throw new AppError(404, "STK_RECEIPT_NOT_FOUND", "Không tìm thấy phiếu nhập");
    if (po.status === "CANCELLED") return this.getPurchaseOrderByCode(poCode);
    if (po.status === "COMPLETED") {
      throw new AppError(409, "STK_RECEIPT_ALREADY_RECORDED", "Phiếu nhập đã được ghi nhận, không thể hủy");
    }
    return prisma.$transaction(async (tx) => {
      const r = await tx.purchaseOrder.updateMany({ where: { id: po.id, status: "DRAFT" }, data: { status: "CANCELLED" } });
      if (r.count === 0) {
        throw new AppError(409, "STK_RECEIPT_ALREADY_RECORDED", "Phiếu nhập đã được ghi nhận, không thể hủy");
      }
      await writeAudit(tx, ctx, {
        action: "CANCEL_PURCHASE_ORDER",
        module: "INVENTORY",
        entityType: "PURCHASE_ORDER",
        entityId: po.id,
        details: { poCode },
      });
      return this.loadDto(tx, po.id);
    });
  }

  // ───────────────────────── Ghi nhận nhập kho (UC04 - bước 5–7) ─────────────────────────

  /**
   * Chuyển DRAFT → COMPLETED, tạo/gộp lô, tăng tồn, ghi thẻ kho. Phải gọi BÊN TRONG transaction.
   * Phiếu đã ghi nhận thì ném STK_RECEIPT_ALREADY_RECORDED, tồn kho không tăng lần hai (UC04 - 6a).
   */
  private async receiveInTx(tx: Tx, poId: number, ctx: AuditContext) {
    // Chiếm phiếu: chỉ MỘT request chuyển được DRAFT → COMPLETED, request song song sẽ không nhập lần hai.
    const claimed = await tx.purchaseOrder.updateMany({
      where: { id: poId, status: "DRAFT" },
      data: { status: "COMPLETED", confirmedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new AppError(409, "STK_RECEIPT_ALREADY_RECORDED", "Phiếu nhập đã được ghi nhận, không tăng tồn kho lần nữa");
    }

    const po = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: poId },
      include: { details: { orderBy: { id: "asc" } }, supplier: true },
    });
    if (po.supplier.status !== "ACTIVE") {
      throw new AppError(422, "STK_SUPPLIER_INVALID", "Nhà cung cấp đã ngừng hợp tác, không thể nhập kho", "supplierCode");
    }

    const products = await tx.product.findMany({
      where: { id: { in: Array.from(new Set(po.details.map((d) => d.productId))) } },
      select: { id: true, status: true },
    });
    const productById = new Map(products.map((p) => [p.id, p]));
    const today = todayVN();

    for (let idx = 0; idx < po.details.length; idx++) {
      const line = po.details[idx];
      const product = productById.get(line.productId);
      if (!product || product.status !== "ACTIVE") {
        throw new AppError(422, "STK_PRODUCT_INVALID", `Dòng ${idx + 1}: sản phẩm đã ngừng kinh doanh, không được nhập`, `items.${idx}.sku`);
      }
      if (dateOnly(line.expDate) <= today) {
        throw new AppError(422, "STK_EXPIRY_INVALID", `Dòng ${idx + 1}: hạn dùng phải sau ngày nhập, hệ thống không nhận hàng đã hết hạn`, `items.${idx}.expDate`);
      }
      if (line.mfgDate && dateOnly(line.mfgDate) > today) {
        throw new AppError(422, "STK_EXPIRY_INVALID", `Dòng ${idx + 1}: ngày sản xuất không được ở tương lai`, `items.${idx}.mfgDate`);
      }
      await this.receiveLine(tx, po, line, idx, ctx);
    }

    await writeAudit(tx, ctx, {
      action: "RECEIVE_PURCHASE_ORDER",
      module: "INVENTORY",
      entityType: "PURCHASE_ORDER",
      entityId: poId,
      details: { poCode: po.poCode, supplierId: po.supplierId, lines: po.details.length, totalAmount: po.totalAmount },
    });
  }

  /** Nhập một dòng: tìm/tạo lô, tăng tồn, tính giá vốn bình quân, ghi thẻ kho, gắn batchId vào dòng phiếu. */
  private async receiveLine(
    tx: Tx,
    po: { id: number; poCode: string },
    line: { id: number; productId: number; lotCode: string; mfgDate: Date | null; expDate: Date; quantity: number; unitCost: Prisma.Decimal },
    idx: number,
    ctx: AuditContext,
  ) {
    // Khóa dòng lô (nếu đã có) để hai phiếu cùng nhập một lô không ghi đè nhau.
    await tx.$queryRaw`SELECT 1 FROM "BATCHES" WHERE product_id = ${line.productId} AND lot_code = ${line.lotCode} FOR UPDATE`;
    const existing = await tx.batch.findUnique({
      where: { productId_lotCode: { productId: line.productId, lotCode: line.lotCode } },
    });

    let batchId: number;
    let balanceAfter: number;

    if (existing) {
      // 5d: lô đang bị khóa để kiểm kho
      if (existing.lockedByCheckId !== null) {
        throw new AppError(409, "STK_BATCH_LOCKED", `Dòng ${idx + 1}: lô ${line.lotCode} đang bị khóa để kiểm kho, vui lòng nhập sau khi kết thúc khóa`, `items.${idx}.lotCode`);
      }
      // 5c: cùng SKU + mã lô nhưng khác hạn dùng → không tự gộp
      const oldExp = dateOnly(existing.expDate);
      const newExp = dateOnly(line.expDate);
      if (oldExp !== newExp) {
        throw new AppError(409, "STK_BATCH_INFO_MISMATCH", `Dòng ${idx + 1}: lô ${line.lotCode} đã có hạn dùng ${oldExp}, khác với ${newExp} trên phiếu. Vui lòng kiểm tra lại, hệ thống không tự gộp lô`, `items.${idx}.expDate`);
      }

      // Giá vốn bình quân gia quyền (DATABASE.md): (tồn × giá cũ + nhập × giá mới) / tổng
      const newQty = existing.onHandQty + line.quantity;
      const avgCost = existing.costPrice
        .mul(existing.onHandQty)
        .add(line.unitCost.mul(line.quantity))
        .div(newQty)
        .toDecimalPlaces(2);

      const updated = await tx.batch.update({
        where: { id: existing.id },
        data: {
          onHandQty: { increment: line.quantity },
          warehouseQuantity: { increment: line.quantity },
          costPrice: avgCost,
          ...(existing.mfgDate === null && line.mfgDate ? { mfgDate: line.mfgDate } : {}),
        },
      });
      batchId = updated.id;
      balanceAfter = updated.onHandQty;
    } else {
      try {
        const created = await tx.batch.create({
          data: {
            productId: line.productId,
            lotCode: line.lotCode,
            mfgDate: line.mfgDate,
            expDate: line.expDate,
            costPrice: line.unitCost,
            onHandQty: line.quantity,
            warehouseQuantity: line.quantity,
            blockedQty: 0,
          },
        });
        batchId = created.id;
        balanceAfter = created.onHandQty;
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError(409, "STK_BATCH_CONFLICT", `Dòng ${idx + 1}: lô ${line.lotCode} vừa được tạo bởi thao tác khác, vui lòng thử lại`, `items.${idx}.lotCode`);
        }
        throw error;
      }
    }

    // Thẻ kho: cùng transaction với việc tăng tồn
    await tx.stockMovement.create({
      data: {
        batchId,
        referenceType: "PURCHASE",
        referenceId: po.id,
        quantityChange: line.quantity,
        balanceAfter,
        reason: `Nhập kho theo phiếu ${po.poCode}`,
        createdBy: ctx.userId,
      },
    });
    await tx.purchaseOrderDetail.update({ where: { id: line.id }, data: { batchId } });
  }
}
