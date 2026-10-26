import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import { dateOnly, endOfDayVN, parseDateOnly, startOfDayVN, todayVN } from "../../utils/date";
import type { ListPurchaseOrdersQuery, PurchaseOrderBody, PurchaseOrderItemInput } from "./purchase-order.schema";

type Tx = Prisma.TransactionClient;

const detailInclude = {
  supplier: { select: { id: true, supplierCode: true, supplierName: true, status: true } },
  creator: { select: { id: true, fullName: true, employeeCode: true } },
  details: {
    include: { product: { select: { id: true, sku: true, productName: true, unit: true } } },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.PurchaseOrderInclude;

const isUniqueViolation = (e: unknown): boolean => (e as { code?: string } | null)?.code === "P2002";

const lineData = (l: PurchaseOrderItemInput) => ({
  productId: l.productId,
  lotCode: l.lotCode,
  mfgDate: l.mfgDate ? parseDateOnly(l.mfgDate) : null,
  expDate: parseDateOnly(l.expDate),
  quantity: l.quantity,
  unitCost: l.unitCost,
  lineTotal: new Prisma.Decimal(l.unitCost).mul(l.quantity),
});

const totalOf = (items: PurchaseOrderItemInput[]) =>
  items.reduce((sum, l) => sum.add(new Prisma.Decimal(l.unitCost).mul(l.quantity)), new Prisma.Decimal(0));

export class PurchaseOrderService {
  // ───────────────────────── Truy vấn ─────────────────────────

  async getPurchaseOrders(query: ListPurchaseOrdersQuery) {
    const { page, pageSize } = query;
    const where: Prisma.PurchaseOrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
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

    const [items, totalItems] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { id: "desc" },
        include: {
          supplier: { select: { id: true, supplierCode: true, supplierName: true } },
          creator: { select: { id: true, fullName: true, employeeCode: true } },
          _count: { select: { details: true } },
        },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);
    return { items, page, pageSize, totalItems };
  }

  async getPurchaseOrderById(id: number, db: Tx = prisma) {
    const row = await db.purchaseOrder.findUnique({ where: { id }, include: detailInclude });
    if (!row) throw new AppError(404, "PO_NOT_FOUND", "Không tìm thấy phiếu nhập");
    return row;
  }

  // ───────────────────────── Kiểm tra dữ liệu ─────────────────────────

  /** Nhà cung cấp và sản phẩm phải tồn tại; NCC phải ACTIVE (DATABASE.md). */
  private async assertRefs(db: Tx, body: PurchaseOrderBody) {
    const supplier = await db.supplier.findUnique({ where: { id: body.supplierId } });
    if (!supplier) throw new AppError(400, "PO_SUPPLIER_NOT_FOUND", "Nhà cung cấp không tồn tại", "supplierId");
    if (supplier.status !== "ACTIVE") {
      throw new AppError(400, "PO_SUPPLIER_INACTIVE", "Nhà cung cấp đã ngừng hợp tác, không thể lập phiếu nhập", "supplierId");
    }

    const ids = Array.from(new Set(body.items.map((i) => i.productId)));
    const found = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const foundIds = new Set(found.map((p) => p.id));
    body.items.forEach((item, idx) => {
      if (!foundIds.has(item.productId)) {
        throw new AppError(400, "PO_PRODUCT_NOT_FOUND", `Dòng ${idx + 1}: sản phẩm không tồn tại`, `items.${idx}.productId`);
      }
      if (item.mfgDate && item.mfgDate >= item.expDate) {
        throw new AppError(400, "PO_MFG_INVALID", `Dòng ${idx + 1}: ngày sản xuất phải trước hạn dùng`, `items.${idx}.mfgDate`);
      }
    });
  }

  // ───────────────────────── Phiếu nháp (UC04 - 4a) ─────────────────────────

  /** PN + yyyymmdd + - + số thứ tự trong ngày, ví dụ PN20260928-01. */
  private async nextPoCode(tx: Tx) {
    const prefix = `PN${todayVN().replace(/-/g, "")}-`;
    const existing = await tx.purchaseOrder.findMany({ where: { poCode: { startsWith: prefix } }, select: { poCode: true } });
    const max = existing.reduce((m, r) => Math.max(m, parseInt(r.poCode.slice(prefix.length), 10) || 0), 0);
    return `${prefix}${String(max + 1).padStart(2, "0")}`;
  }

  async createDraft(body: PurchaseOrderBody, ctx: AuditContext) {
    await this.assertRefs(prisma, body);

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          const po = await tx.purchaseOrder.create({
            data: {
              poCode: await this.nextPoCode(tx),
              supplierId: body.supplierId,
              supplierInvoiceNo: body.supplierInvoiceNo ?? null,
              note: body.note ?? null,
              totalAmount: totalOf(body.items),
              status: "DRAFT",
              createdBy: ctx.userId,
              details: { create: body.items.map(lineData) },
            },
            include: detailInclude,
          });
          await writeAudit(tx, ctx, {
            action: "CREATE_PURCHASE_ORDER",
            module: "INVENTORY",
            entityType: "PURCHASE_ORDER",
            entityId: po.id,
            details: { poCode: po.poCode, supplierId: po.supplierId, lines: body.items.length },
          });
          return po;
        });
      } catch (error) {
        if (isUniqueViolation(error)) continue; // trùng mã phiếu do tạo đồng thời → sinh lại
        throw error;
      }
    }
    throw new AppError(409, "PO_CODE_CONFLICT", "Không tạo được mã phiếu nhập, vui lòng thử lại");
  }

  /** Thay toàn bộ nội dung phiếu nháp. Phiếu đã ghi nhận/hủy thì không sửa (DATABASE.md ràng buộc 4). */
  async updateDraft(id: number, body: PurchaseOrderBody, ctx: AuditContext) {
    await this.getPurchaseOrderById(id);
    await this.assertRefs(prisma, body);

    return prisma.$transaction(async (tx) => {
      const r = await tx.purchaseOrder.updateMany({
        where: { id, status: "DRAFT" },
        data: {
          supplierId: body.supplierId,
          supplierInvoiceNo: body.supplierInvoiceNo ?? null,
          note: body.note ?? null,
          totalAmount: totalOf(body.items),
        },
      });
      if (r.count === 0) throw new AppError(409, "PO_NOT_EDITABLE", "Chỉ sửa được phiếu nhập đang ở trạng thái nháp");

      await tx.purchaseOrderDetail.deleteMany({ where: { poId: id } });
      await tx.purchaseOrderDetail.createMany({ data: body.items.map((l) => ({ poId: id, ...lineData(l) })) });
      await writeAudit(tx, ctx, {
        action: "UPDATE_PURCHASE_ORDER",
        module: "INVENTORY",
        entityType: "PURCHASE_ORDER",
        entityId: id,
        details: { lines: body.items.length },
      });
      return this.getPurchaseOrderById(id, tx);
    });
  }

  async cancelDraft(id: number, ctx: AuditContext) {
    const po = await this.getPurchaseOrderById(id);
    if (po.status === "CANCELLED") return po;
    if (po.status === "COMPLETED") {
      throw new AppError(409, "PO_NOT_CANCELLABLE", "Phiếu nhập đã ghi nhận, không thể hủy");
    }
    return prisma.$transaction(async (tx) => {
      const r = await tx.purchaseOrder.updateMany({ where: { id, status: "DRAFT" }, data: { status: "CANCELLED" } });
      if (r.count === 0) throw new AppError(409, "PO_NOT_CANCELLABLE", "Phiếu nhập đã ghi nhận, không thể hủy");
      await writeAudit(tx, ctx, {
        action: "CANCEL_PURCHASE_ORDER",
        module: "INVENTORY",
        entityType: "PURCHASE_ORDER",
        entityId: id,
        details: { poCode: po.poCode },
      });
      return this.getPurchaseOrderById(id, tx);
    });
  }

  // ───────────────────────── Xác nhận nhập kho (UC04 - bước 5–7) ─────────────────────────

  /**
   * Chuyển DRAFT → COMPLETED, tạo/gộp lô, tăng tồn, ghi thẻ kho. Tất cả trong MỘT transaction (6b):
   * lỗi ở bất kỳ dòng nào thì hoàn tác toàn bộ, chứng từ và tồn kho không bao giờ lệch nhau.
   * Gọi lại với phiếu đã ghi nhận thì trả phiếu hiện tại, không tăng tồn lần nữa (6a).
   */
  async confirmPurchaseOrder(id: number, ctx: AuditContext) {
    await this.getPurchaseOrderById(id); // 404 nếu không có

    const outcome = await prisma.$transaction(
      async (tx) => {
        // Chiếm phiếu: chỉ MỘT request chuyển được DRAFT → COMPLETED, request song song sẽ không nhập lần hai.
        const claimed = await tx.purchaseOrder.updateMany({
          where: { id, status: "DRAFT" },
          data: { status: "COMPLETED", confirmedAt: new Date() },
        });
        if (claimed.count === 0) return "NOT_DRAFT" as const;

        const po = await tx.purchaseOrder.findUniqueOrThrow({
          where: { id },
          include: { details: { orderBy: { id: "asc" } }, supplier: true },
        });
        const today = todayVN();

        if (po.supplier.status !== "ACTIVE") {
          throw new AppError(409, "PO_SUPPLIER_INACTIVE", "Nhà cung cấp đã ngừng hợp tác, không thể nhập kho", "supplierId");
        }

        const products = await tx.product.findMany({
          where: { id: { in: Array.from(new Set(po.details.map((d) => d.productId))) } },
          select: { id: true, status: true, sku: true },
        });
        const productById = new Map(products.map((p) => [p.id, p]));

        for (let idx = 0; idx < po.details.length; idx++) {
          const line = po.details[idx];
          const field = (name: string) => `items.${idx}.${name}`;
          const product = productById.get(line.productId);
          if (!product || product.status !== "ACTIVE") {
            throw new AppError(400, "PO_PRODUCT_NOT_ALLOWED", `Dòng ${idx + 1}: sản phẩm đã ngừng kinh doanh, không được nhập`, field("productId"));
          }
          const exp = dateOnly(line.expDate);
          if (exp <= today) {
            throw new AppError(400, "PO_EXP_EXPIRED", `Dòng ${idx + 1}: hạn dùng phải sau ngày nhập, hệ thống không nhận hàng đã hết hạn`, field("expDate"));
          }
          if (line.mfgDate && dateOnly(line.mfgDate) > today) {
            throw new AppError(400, "PO_MFG_INVALID", `Dòng ${idx + 1}: ngày sản xuất không được ở tương lai`, field("mfgDate"));
          }
          await this.receiveLine(tx, po, line, idx, ctx);
        }

        await writeAudit(tx, ctx, {
          action: "CONFIRM_PURCHASE_ORDER",
          module: "INVENTORY",
          entityType: "PURCHASE_ORDER",
          entityId: id,
          details: { poCode: po.poCode, supplierId: po.supplierId, lines: po.details.length, totalAmount: po.totalAmount },
        });
        return "CONFIRMED" as const;
      },
      { timeout: 30_000, maxWait: 10_000 },
    );

    const po = await this.getPurchaseOrderById(id);
    if (outcome === "NOT_DRAFT" && po.status === "CANCELLED") {
      throw new AppError(409, "PO_CANCELLED", "Phiếu nhập đã bị hủy, không thể xác nhận");
    }
    return { po, alreadyConfirmed: outcome === "NOT_DRAFT" };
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
    await tx.$queryRaw`SELECT batch_id FROM "BATCHES" WHERE product_id = ${line.productId} AND lot_code = ${line.lotCode} FOR UPDATE`;
    const existing = await tx.batch.findUnique({
      where: { productId_lotCode: { productId: line.productId, lotCode: line.lotCode } },
    });

    let batchId: number;
    let balanceAfter: number;

    if (existing) {
      // 5d: lô đang bị khóa để kiểm kho
      if (existing.lockedByCheckId !== null) {
        throw new AppError(409, "PO_BATCH_LOCKED", `Dòng ${idx + 1}: lô ${line.lotCode} đang bị khóa để kiểm kho, vui lòng nhập sau khi kết thúc khóa`, `items.${idx}.lotCode`);
      }
      // 5c: cùng SKU + mã lô nhưng khác hạn dùng → không tự gộp
      const oldExp = dateOnly(existing.expDate);
      const newExp = dateOnly(line.expDate);
      if (oldExp !== newExp) {
        throw new AppError(409, "PO_LOT_EXP_MISMATCH", `Dòng ${idx + 1}: lô ${line.lotCode} đã có hạn dùng ${oldExp}, khác với ${newExp} trên phiếu. Vui lòng kiểm tra lại, hệ thống không tự gộp lô`, `items.${idx}.expDate`);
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
            blockedQty: 0,
          },
        });
        batchId = created.id;
        balanceAfter = created.onHandQty;
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError(409, "PO_LOT_CONFLICT", `Dòng ${idx + 1}: lô ${line.lotCode} vừa được tạo bởi thao tác khác, vui lòng thử lại`, `items.${idx}.lotCode`);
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
