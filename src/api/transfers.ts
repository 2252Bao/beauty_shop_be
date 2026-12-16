import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { writeAudit } from "../core/audit";
import { HttpError, created, keywordOf, notFound, ok, pageArgs, parseBody } from "../core/http";
import type { AuthCtx, Route } from "../core/router";
import { compactDayVN, dateOnly, dayVN, isoVN } from "../core/time";
import { displayAvailable, displayQtyOf, locationOf, nextDailyCode, warehouseAvailable } from "./stock-lib";

/**
 * Phiếu điều chuyển hàng giữa kho và kệ trưng bày (STK-TRANSFER).
 * Khớp `SE100-FE/client/src/mocks/handlers/transfers.ts`: tổng tồn của lô không đổi, chỉ chuyển
 * `warehouse_quantity`. Mỗi dòng lưu tồn kho/kệ trước và sau để xem lại sau này.
 */

const DIRECTIONS = ["WAREHOUSE_TO_DISPLAY", "DISPLAY_TO_WAREHOUSE"] as const;
type Direction = (typeof DIRECTIONS)[number];

const lineSchema = z.object({ batchId: z.number().int().positive(), quantity: z.number().int().positive() });
const schema = z.object({
  direction: z.enum(DIRECTIONS),
  note: z.string().trim().max(255).optional(),
  lines: z.array(lineSchema).min(1),
});
/** Kiểu cũ một lô (FE giữ để tương thích). */
const legacySchema = z.object({
  direction: z.enum(DIRECTIONS),
  batchId: z.number().int().positive(),
  quantity: z.number().int().positive(),
});

const include = {
  creator: { select: { fullName: true } },
  items: {
    include: { product: { select: { sku: true, productName: true } }, batch: { select: { lotCode: true, expDate: true } } },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.TransferNoteInclude;
type NoteRow = Prisma.TransferNoteGetPayload<{ include: typeof include }>;

/** `StockTransfer` dạng FE (types/stock.ts). Các trường một dòng ở cuối giữ tương thích FE cũ. */
function toTransfer(t: NoteRow) {
  const lines = t.items.map((i) => ({
    batchId: i.batchId,
    productId: i.productId,
    sku: i.product.sku,
    productName: i.product.productName,
    lotCode: i.batch.lotCode,
    expDate: dateOnly(i.batch.expDate),
    quantity: i.quantity,
    warehouseBefore: i.warehouseBefore ?? 0,
    warehouseAfter: i.warehouseAfter ?? 0,
    displayBefore: i.displayBefore ?? 0,
    displayAfter: i.displayAfter ?? 0,
  }));
  const first = lines[0];
  return {
    id: t.id,
    transferCode: t.transferCode,
    direction: t.direction as Direction,
    lines,
    lineCount: lines.length,
    productCount: new Set(lines.map((l) => l.productId)).size,
    totalQuantity: lines.reduce((n, l) => n + l.quantity, 0),
    note: t.note ?? null,
    createdAt: isoVN(t.createdAt),
    createdByName: t.creator.fullName,
    ...(first ? {
      batchId: first.batchId, productId: first.productId, sku: first.sku, productName: first.productName,
      lotCode: first.lotCode, expDate: first.expDate, quantity: first.quantity,
      warehouseBefore: first.warehouseBefore, warehouseAfter: first.warehouseAfter,
      displayBefore: first.displayBefore, displayAfter: first.displayAfter,
    } : {}),
  };
}

const nextCode = (now: Date) => nextDailyCode("DC", compactDayVN(now), 3, async (head) =>
  (await prisma.transferNote.findMany({ where: { transferCode: { startsWith: head } }, select: { transferCode: true } }))
    .map((t) => t.transferCode));

async function list({ query }: AuthCtx) {
  const kw = keywordOf(query);
  const direction = query.get("direction");
  const contains = { contains: kw, mode: "insensitive" as const };
  const where: Prisma.TransferNoteWhereInput = {
    ...(direction && direction !== "ALL" ? { direction } : {}),
    ...(kw ? {
      OR: [
        { transferCode: contains },
        { items: { some: { OR: [{ product: { sku: contains } }, { product: { productName: contains } }, { batch: { lotCode: contains } }] } } },
      ],
    } : {}),
  };
  const { page, pageSize, skip, take } = pageArgs(query);
  const [rows, totalItems] = await Promise.all([
    prisma.transferNote.findMany({ where, include, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }),
    prisma.transferNote.count({ where }),
  ]);
  return ok({ items: rows.map(toTransfer), page, pageSize, totalItems }, "Lấy phiếu điều chuyển thành công");
}

async function detail({ params }: AuthCtx) {
  const id = Number(params.id);
  const row = Number.isInteger(id) && id > 0 ? await prisma.transferNote.findUnique({ where: { id }, include }) : null;
  if (!row) throw notFound("STK_TRANSFER_NOT_FOUND", "Không tìm thấy phiếu điều chuyển");
  return ok(toTransfer(row), "Lấy chi tiết phiếu điều chuyển thành công");
}

async function create({ body, now, user, ip }: AuthCtx) {
  const parsed = parseBody(z.union([schema, legacySchema]), body);
  const input = "lines" in parsed
    ? parsed
    : { direction: parsed.direction, note: undefined, lines: [{ batchId: parsed.batchId, quantity: parsed.quantity }] };
  const toDisplay = input.direction === "WAREHOUSE_TO_DISPLAY";
  // Gộp các dòng trùng lô.
  const quantities = new Map<number, number>();
  for (const line of input.lines) quantities.set(line.batchId, (quantities.get(line.batchId) ?? 0) + line.quantity);
  const today = dayVN(now);
  const transferCode = await nextCode(now);

  const id = await prisma.$transaction(async (tx) => {
    const batches = await tx.batch.findMany({ where: { id: { in: [...quantities.keys()] } } });
    const byId = new Map(batches.map((b) => [b.id, b]));
    // Kiểm kê kệ đang chạy theo sản phẩm thì khóa luôn các lô của sản phẩm đó (kể cả lô chưa gắn cờ khóa).
    const displayChecks = await tx.inventoryCheck.findMany({
      where: { recordType: "CHECK", status: "IN_PROGRESS", checkType: "DISPLAY" },
      select: { scopes: { select: { productId: true } }, details: { select: { productId: true } } },
    });
    const productsInDisplayCheck = new Set(displayChecks.flatMap((c) =>
      [...c.scopes, ...c.details].flatMap((x) => (x.productId ? [x.productId] : []))));

    // Kiểm tra toàn bộ phiếu trước khi đổi bất kỳ lô nào.
    const validated = [...quantities].map(([batchId, quantity]) => {
      const batch = byId.get(batchId);
      if (!batch) throw notFound("STK_BATCH_NOT_FOUND", "Không tìm thấy lô hàng");
      if (batch.lockedByCheckId || batch.displayLockedByCheckId || productsInDisplayCheck.has(batch.productId)) {
        throw new HttpError(409, "STK_BATCH_LOCKED", `Lô ${batch.lotCode} đang khóa kiểm kê tại vị trí nguồn hoặc đích`);
      }
      if (toDisplay && dateOnly(batch.expDate) < today) {
        throw new HttpError(422, "STK_BATCH_EXPIRED", `Lô ${batch.lotCode} đã hết hạn, không thể đưa ra kệ`);
      }
      const loc = locationOf(batch);
      const available = toDisplay ? warehouseAvailable(loc) : displayAvailable(loc);
      if (quantity > available) {
        throw new HttpError(422, "STK_LOCATION_INSUFFICIENT", `Lô ${batch.lotCode} tại vị trí xuất chỉ còn ${available} sản phẩm`);
      }
      return { batch, quantity };
    });

    const note = await tx.transferNote.create({
      data: { transferCode, direction: input.direction, note: input.note?.trim() || null, createdBy: user.id, createdAt: now },
    });
    for (const { batch, quantity } of validated) {
      const warehouseBefore = batch.warehouseQuantity;
      const displayBefore = displayQtyOf(locationOf(batch));
      const warehouseAfter = warehouseBefore + (toDisplay ? -quantity : quantity);
      // Cập nhật có điều kiện: lô bị đổi bởi giao dịch khác sau lúc đọc thì báo lỗi thay vì ghi đè.
      const updated = await tx.batch.updateMany({
        where: { id: batch.id, warehouseQuantity: warehouseBefore, onHandQty: batch.onHandQty },
        data: { warehouseQuantity: warehouseAfter },
      });
      if (updated.count !== 1) {
        throw new HttpError(409, "STK_BATCH_CHANGED", `Lô ${batch.lotCode} vừa thay đổi, vui lòng tải lại và thử lại`);
      }
      await tx.transferNoteItem.create({
        data: {
          transferNoteId: note.id, productId: batch.productId, batchId: batch.id, quantity,
          warehouseBefore, warehouseAfter, displayBefore, displayAfter: batch.onHandQty - warehouseAfter,
        },
      });
      // Thẻ kho: tổng tồn không đổi nên quantityChange = 0; lý do ghi rõ chiều và số lượng.
      await tx.stockMovement.create({
        data: {
          batchId: batch.id, referenceType: "TRANSFER", referenceId: BigInt(note.id), quantityChange: 0,
          balanceAfter: batch.onHandQty, createdBy: user.id, createdAt: now,
          reason: `${toDisplay ? "Kho → Kệ" : "Kệ → Kho"}: ${quantity} (kho ${warehouseBefore}→${warehouseAfter})`,
        },
      });
    }
    await writeAudit(tx, user, {
      action: "CREATE_STOCK_TRANSFER", module: "STOCK", entityType: "TRANSFER", entityId: note.id,
      details: { after: { transferCode, direction: input.direction, lines: validated.map((v) => ({ batchId: v.batch.id, quantity: v.quantity })) } },
    }, ip);
    return note.id;
  });
  const row = await prisma.transferNote.findUniqueOrThrow({ where: { id }, include });
  return created(toTransfer(row), "Đã lập phiếu điều chuyển hàng");
}

export const transferRoutes: Route[] = [
  { method: "GET", path: "/stock/transfers", permission: "STOCK_TRANSFER_VIEW", handler: list },
  { method: "GET", path: "/stock/transfers/:id", permission: "STOCK_TRANSFER_VIEW", handler: detail },
  { method: "POST", path: "/stock/transfers", permission: "STOCK_TRANSFER_CREATE", handler: create },
];
