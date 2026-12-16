import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, num, ok, pageArgs, parseBody } from "../core/http";
import type { AuthCtx, Route } from "../core/router";
import { compactDayVN, dateOnly, dayVN, isoVN, parseDateOnly } from "../core/time";
import { maxExpiryDateForProduct, weightedAverageCost } from "../domain/stock/batch";
import { collectPurchaseWarnings } from "../domain/stock/purchase-warnings";
import { expiryFieldsOf } from "./catalog";
import { applyStockChange, assertBatchNotLocked, nextDailyCode, toBatch } from "./stock-lib";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ (định dạng YYYY-MM-DD)");
const lineSchema = z.object({
  productId: z.number({ error: "Vui lòng chọn sản phẩm" }).int().positive("Vui lòng chọn sản phẩm"),
  lotCode: z.string().trim().min(1, "Vui lòng nhập mã lô").max(50, "Mã lô tối đa 50 ký tự"),
  mfgDate: z.union([dateStr, z.literal("")]).optional(),
  expDate: dateStr,
  quantity: z.number({ error: "Số lượng phải là số" }).int("Số lượng phải là số nguyên").min(1, "Số lượng phải lớn hơn 0"),
  unitCost: z.number({ error: "Giá nhập phải là số" }).int("Giá nhập phải là số nguyên").min(0, "Giá nhập không được âm"),
});
const orderSchema = z.object({
  supplierId: z.number({ error: "Vui lòng chọn nhà cung cấp" }).int().positive("Vui lòng chọn nhà cung cấp"),
  supplierInvoiceNo: z.string().trim().max(50).optional(),
  note: z.string().trim().optional(),
  lines: z.array(lineSchema).min(1, "Phiếu nhập phải có ít nhất một dòng"),
});
type OrderInput = z.infer<typeof orderSchema>;
const previewSchema = z.object({
  lines: z.array(z.object({ productId: z.number().int().positive(), lotCode: z.string().min(1), expDate: dateStr })).min(1),
});

export const orderInclude = {
  supplier: true,
  creator: { select: { fullName: true } },
  details: { include: { product: true }, orderBy: { id: "asc" } },
} satisfies Prisma.PurchaseOrderInclude;
type OrderRow = Prisma.PurchaseOrderGetPayload<{ include: typeof orderInclude }>;

/** `PurchaseOrder` (header) của FE. */
function toHeader(o: OrderRow) {
  return {
    id: o.id,
    poCode: o.poCode,
    supplierId: o.supplierId,
    supplierCode: o.supplier.supplierCode,
    supplierName: o.supplier.supplierName,
    supplierInvoiceNo: o.supplierInvoiceNo,
    totalAmount: num(o.totalAmount),
    status: o.status as "DRAFT" | "COMPLETED" | "CANCELLED",
    note: o.note,
    createdBy: o.createdBy,
    createdByName: o.creator.fullName,
    createdAt: isoVN(o.createdAt),
    confirmedAt: isoVN(o.confirmedAt),
    lineCount: o.details.length,
    productCount: new Set(o.details.map((d) => d.productId)).size,
    totalQuantity: o.details.reduce((n, d) => n + d.quantity, 0),
  };
}

/** `PurchaseOrderDetail`, dòng của phiếu nháp kèm cờ lô đã có. */
export async function toDetail(o: OrderRow) {
  const existing = o.status === "DRAFT" && o.details.length > 0
    ? await prisma.batch.findMany({
      where: { OR: o.details.map((d) => ({ productId: d.productId, lotCode: { equals: d.lotCode, mode: "insensitive" as const } })) },
      select: { productId: true, lotCode: true },
    })
    : [];
  return {
    ...toHeader(o),
    lines: o.details.map((d) => ({
      id: d.id,
      productId: d.productId,
      sku: d.product.sku,
      productName: d.product.productName,
      lotCode: d.lotCode,
      mfgDate: dateOnly(d.mfgDate),
      expDate: dateOnly(d.expDate),
      quantity: d.quantity,
      unitCost: num(d.unitCost),
      lineTotal: num(d.lineTotal),
      batchId: d.batchId,
      existingBatch: o.status === "DRAFT"
        ? existing.some((b) => b.productId === d.productId && b.lotCode.toLowerCase() === d.lotCode.toLowerCase())
        : undefined,
    })),
  };
}

export async function findOrder(id: string): Promise<OrderRow> {
  const numeric = /^\d+$/.test(id) ? Number(id) : -1;
  const found = await prisma.purchaseOrder.findFirst({ where: { OR: [{ id: numeric }, { poCode: id }] }, include: orderInclude });
  if (!found) throw notFound("STK_PO_NOT_FOUND", "Không tìm thấy phiếu nhập kho");
  return found;
}

function assertEditable(order: { status: string }) {
  if (order.status !== "DRAFT") {
    throw new HttpError(409, "STK_PO_NOT_EDITABLE", "Phiếu đã hoàn tất hoặc đã hủy, không thể sửa hay xóa (luật 41)");
  }
}

/** Kiểm tra nghiệp vụ chung của phiếu nhập. */
async function validateLines(input: OrderInput, today: string) {
  const supplier = await prisma.supplier.findUnique({ where: { id: input.supplierId } });
  if (!supplier) throw notFound("SUPP_NOT_FOUND", "Không tìm thấy nhà cung cấp");
  if (supplier.status !== "ACTIVE") throw new HttpError(422, "STK_SUPPLIER_INACTIVE", "Chỉ được chọn nhà cung cấp đang hợp tác");
  const products = await prisma.product.findMany({ where: { id: { in: input.lines.map((l) => l.productId) } } });
  const seen = new Set<string>();
  input.lines.forEach((line, index) => {
    const product = products.find((p) => p.id === line.productId);
    if (!product) throw notFound("PROD_NOT_FOUND", `Dòng ${index + 1}: không tìm thấy sản phẩm`);
    if (product.status !== "ACTIVE") throw new HttpError(422, "STK_PRODUCT_INACTIVE", `Dòng ${index + 1}: sản phẩm đã ngừng kinh doanh`);
    const key = `${line.productId}|${line.lotCode.toLowerCase()}`;
    if (seen.has(key)) throw new HttpError(422, "STK_DUPLICATE_LOT", `Dòng ${index + 1}: mã lô ${line.lotCode} bị trùng trong phiếu`);
    seen.add(key);
    if (line.expDate <= today) throw new HttpError(422, "STK_EXP_DATE_INVALID", `Dòng ${index + 1}: hạn dùng phải sau ngày nhập`);
    if (line.mfgDate && line.mfgDate > line.expDate) {
      throw new HttpError(422, "STK_MFG_DATE_INVALID", `Dòng ${index + 1}: ngày sản xuất phải trước hạn dùng`);
    }
    const maxAllowed = line.mfgDate ? maxExpiryDateForProduct(line.mfgDate, {
      shelfLifeMonths: product.shelfLifeMonths, shelfLifeValue: product.shelfLifeValue,
      shelfLifeUnit: product.shelfLifeUnit as "days" | "months" | "years" | null,
    }) : undefined;
    if (maxAllowed && line.expDate > maxAllowed) {
      throw new HttpError(422, "STK_EXP_DATE_EXCEEDS_SHELF_LIFE",
        `Dòng ${index + 1}: HSD ${line.expDate} vượt quá hạn sử dụng tối đa (${product.shelfLifeValue ?? product.shelfLifeMonths} ${product.shelfLifeUnit ?? "months"}) kể từ NSX ${line.mfgDate}`);
    }
  });
  return products;
}

async function warningsFor(lines: { productId: number; sku: string; lotCode: string; expDate: string }[], today: string) {
  const productIds = [...new Set(lines.map((l) => l.productId))];
  const [batches, products] = await Promise.all([
    prisma.batch.findMany({ where: { productId: { in: productIds } } }),
    prisma.product.findMany({ where: { id: { in: productIds } } }),
  ]);
  return collectPurchaseWarnings(
    lines,
    batches.map(toBatch),
    products.map((p) => ({ id: p.id, ...expiryFieldsOf(p) })),
    today,
  );
}

const detailRows = (input: OrderInput) => input.lines.map((l) => ({
  productId: l.productId,
  lotCode: l.lotCode,
  mfgDate: l.mfgDate ? parseDateOnly(l.mfgDate) : null,
  expDate: parseDateOnly(l.expDate),
  quantity: l.quantity,
  unitCost: l.unitCost,
  lineTotal: l.quantity * l.unitCost,
}));
const totalOf = (input: OrderInput) => input.lines.reduce((n, l) => n + l.quantity * l.unitCost, 0);

async function confirm({ params, headers, now, user }: AuthCtx) {
  const key = String(headers["idempotency-key"] ?? "").trim();
  if (!key) throw new HttpError(400, "COMMON_IDEMPOTENCY_KEY_REQUIRED", "Thiếu header Idempotency-Key");
  const order = await findOrder(params.id);
  const scoped = `po-confirm:${key}`;
  const used = await prisma.idempotencyKey.findUnique({ where: { key: scoped } });
  if (used) {
    if (used.resourceId !== order.id) throw new HttpError(409, "COMMON_IDEMPOTENCY_KEY_REUSED", "Idempotency-Key đã dùng cho chứng từ khác");
    return ok({ order: await toDetail(order), warnings: [] }, "Phiếu đã được xác nhận trước đó"); // luật 30
  }
  if (order.status === "COMPLETED") throw new HttpError(409, "STK_PO_ALREADY_CONFIRMED", "Phiếu đã xác nhận nhập kho, không cộng tồn lần hai");
  assertEditable(order);
  const today = dayVN(now);
  const input: OrderInput = {
    supplierId: order.supplierId,
    lines: order.details.map((d) => ({
      productId: d.productId, lotCode: d.lotCode, mfgDate: dateOnly(d.mfgDate) ?? undefined,
      expDate: dateOnly(d.expDate), quantity: d.quantity, unitCost: num(d.unitCost),
    })),
  };
  await validateLines(input, today);
  const warnings = await warningsFor(order.details.map((d) => ({
    productId: d.productId, sku: d.product.sku, lotCode: d.lotCode, expDate: dateOnly(d.expDate),
  })), today);

  // Một giao dịch: lỗi ở bất kỳ dòng nào thì không ghi gì (luật 28, 40).
  await prisma.$transaction(async (tx) => {
    for (const line of order.details) {
      let batch = await tx.batch.findFirst({ where: { productId: line.productId, lotCode: { equals: line.lotCode, mode: "insensitive" } } });
      let costPrice: number | undefined;
      if (batch) {
        assertBatchNotLocked(batch, "WAREHOUSE"); // hàng nhập vào kho: chỉ khóa kho mới chặn
        if (dateOnly(batch.expDate) !== dateOnly(line.expDate)) {
          throw new HttpError(422, "STK_LOT_EXP_MISMATCH",
            `Lô ${line.lotCode} đã có trong kho với hạn dùng khác (${dateOnly(batch.expDate)}); cùng một lô phải cùng hạn dùng`);
        }
        costPrice = weightedAverageCost(batch.onHandQty, num(batch.costPrice), line.quantity, num(line.unitCost));
      } else {
        batch = await tx.batch.create({
          data: {
            productId: line.productId, lotCode: line.lotCode, mfgDate: line.mfgDate, expDate: line.expDate,
            costPrice: line.unitCost, onHandQty: 0, blockedQty: 0, createdAt: now,
          },
        });
      }
      await applyStockChange(tx, {
        batchId: batch.id, change: line.quantity, location: "WAREHOUSE", referenceType: "PURCHASE", referenceId: order.id,
        reason: `Nhập kho theo phiếu ${order.poCode}`, userId: user.id, costPrice, createdAt: now,
      });
      await tx.purchaseOrderDetail.update({ where: { id: line.id }, data: { batchId: batch.id } });
    }
    await tx.purchaseOrder.update({ where: { id: order.id }, data: { status: "COMPLETED", confirmedAt: now } });
    await tx.idempotencyKey.create({ data: { key: scoped, scope: "po-confirm", resourceId: order.id } });
  });
  return ok({ order: await toDetail(await findOrder(String(order.id))), warnings }, "Xác nhận nhập kho thành công");
}

export const purchaseOrderRoutes: Route[] = [
  {
    method: "GET",
    path: "/purchase-orders",
    permission: "STOCK_IMPORT_VIEW",
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const supplierId = Number(query.get("supplierId")) || null;
      const where: Prisma.PurchaseOrderWhereInput = {
        ...(kw ? {
          OR: [
            { poCode: { contains: kw, mode: "insensitive" } },
            { supplier: { supplierName: { contains: kw, mode: "insensitive" } } },
            { supplierInvoiceNo: { contains: kw, mode: "insensitive" } },
          ],
        } : {}),
        ...(status ? { status } : {}),
        ...(supplierId ? { supplierId } : {}),
      };
      const { page, pageSize, skip, take } = pageArgs(query);
      const [rows, totalItems] = await Promise.all([
        prisma.purchaseOrder.findMany({ where, include: orderInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }),
        prisma.purchaseOrder.count({ where }),
      ]);
      return ok({ items: rows.map(toHeader), page, pageSize, totalItems }, "Lấy danh sách phiếu nhập kho thành công");
    },
  },
  {
    method: "POST",
    path: "/purchase-orders/preview-warnings",
    permission: "STOCK_IMPORT_VIEW",
    handler: async ({ body, now }) => {
      const input = parseBody(previewSchema, body);
      const products = await prisma.product.findMany({ where: { id: { in: input.lines.map((l) => l.productId) } } });
      const lines = input.lines.map((l) => ({ ...l, sku: products.find((p) => p.id === l.productId)?.sku ?? "" }));
      return ok(await warningsFor(lines, dayVN(now)), "Kiểm tra cảnh báo thành công");
    },
  },
  {
    method: "GET",
    path: "/purchase-orders/:id",
    permission: "STOCK_IMPORT_VIEW",
    handler: async ({ params }) => ok(await toDetail(await findOrder(params.id)), "Lấy chi tiết phiếu nhập thành công"),
  },
  {
    method: "POST",
    path: "/purchase-orders",
    permission: "STOCK_IMPORT_CREATE",
    handler: async ({ body, now, user }) => {
      const input = parseBody(orderSchema, body);
      await validateLines(input, dayVN(now));
      const poCode = await nextDailyCode("PN", compactDayVN(now), 2, async (head) =>
        (await prisma.purchaseOrder.findMany({ where: { poCode: { startsWith: head } }, select: { poCode: true } })).map((o) => o.poCode));
      const created = await prisma.purchaseOrder.create({
        data: {
          poCode,
          supplierId: input.supplierId,
          supplierInvoiceNo: input.supplierInvoiceNo || null,
          note: input.note || null,
          totalAmount: totalOf(input),
          status: "DRAFT",
          createdBy: user.id,
          createdAt: now,
          details: { create: detailRows(input) },
        },
      });
      return ok(await toDetail(await findOrder(String(created.id))), "Đã lưu phiếu nhập nháp", 201);
    },
  },
  {
    method: "PUT",
    path: "/purchase-orders/:id",
    permission: "STOCK_IMPORT_CREATE",
    handler: async ({ params, body, now }) => {
      const input = parseBody(orderSchema, body);
      const order = await findOrder(params.id);
      assertEditable(order);
      await validateLines(input, dayVN(now));
      await prisma.$transaction(async (tx) => {
        await tx.purchaseOrderDetail.deleteMany({ where: { poId: order.id } });
        await tx.purchaseOrder.update({
          where: { id: order.id },
          data: {
            supplierId: input.supplierId,
            supplierInvoiceNo: input.supplierInvoiceNo || null,
            note: input.note || null,
            totalAmount: totalOf(input),
            details: { create: detailRows(input) },
          },
        });
      });
      return ok(await toDetail(await findOrder(String(order.id))), "Đã cập nhật phiếu nhập nháp");
    },
  },
  {
    method: "POST",
    path: "/purchase-orders/:id/cancel",
    permission: "STOCK_IMPORT_CREATE",
    handler: async ({ params }) => {
      const order = await findOrder(params.id);
      assertEditable(order);
      await prisma.purchaseOrder.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
      return ok(await toDetail(await findOrder(String(order.id))), "Đã hủy phiếu nhập nháp");
    },
  },
  {
    method: "POST",
    path: "/purchase-orders/:id/confirm",
    permission: "STOCK_IMPORT_CREATE",
    handler: confirm,
  },
];
