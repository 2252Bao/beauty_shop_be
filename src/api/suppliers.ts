import type { Prisma, Supplier } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { HttpError, filterOf, keywordOf, notFound, num, ok, paginate, parseBody } from "../core/http";
import type { Route } from "../core/router";
import { isoVN } from "../core/time";

const phone = z.string().transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^[0-9]{10,11}$/, "Số điện thoại không hợp lệ (10–11 số)"));
const optionalText = z.string().trim().optional().transform((v) => (v ? v : undefined));

const supplierSchema = z.object({
  supplierName: z.string().trim().min(1, "Vui lòng nhập tên nhà cung cấp"),
  taxCode: optionalText,
  phoneNumber: phone,
  email: z.union([z.email("Email không hợp lệ"), z.literal("")]).optional(),
  address: z.string().trim().min(1, "Vui lòng nhập địa chỉ"),
  contactPerson: optionalText,
  note: optionalText,
});
const deactivateSchema = z.object({ acknowledgeDraft: z.boolean().optional() }).optional();

type Stats = { orderCount: number; totalPurchaseAmount: number; lastPurchaseDate: string | null; brands: string[]; draftOrderCount: number };

/** Số liệu tính từ phiếu nhập: một truy vấn cho nhiều NCC. */
async function statsFor(supplierIds: number[]): Promise<Map<number, Stats>> {
  const orders = await prisma.purchaseOrder.findMany({
    where: { supplierId: { in: supplierIds }, status: { in: ["COMPLETED", "DRAFT"] } },
    select: {
      supplierId: true, status: true, totalAmount: true, confirmedAt: true, createdAt: true,
      details: { select: { product: { select: { brand: { select: { brandName: true } } } } } },
    },
  });
  const map = new Map<number, Stats & { brandSet: Set<string>; last: Date | null }>();
  for (const id of supplierIds) map.set(id, { orderCount: 0, totalPurchaseAmount: 0, lastPurchaseDate: null, brands: [], draftOrderCount: 0, brandSet: new Set(), last: null });
  for (const o of orders) {
    const s = map.get(o.supplierId)!;
    if (o.status === "DRAFT") {
      s.draftOrderCount++;
      continue;
    }
    s.orderCount++;
    s.totalPurchaseAmount += num(o.totalAmount);
    const at = o.confirmedAt ?? o.createdAt;
    if (!s.last || at > s.last) s.last = at;
    o.details.forEach((d) => s.brandSet.add(d.product.brand.brandName));
  }
  const out = new Map<number, Stats>();
  for (const [id, s] of map) {
    out.set(id, {
      orderCount: s.orderCount, totalPurchaseAmount: s.totalPurchaseAmount, lastPurchaseDate: isoVN(s.last),
      brands: [...s.brandSet], draftOrderCount: s.draftOrderCount,
    });
  }
  return out;
}

export function toSupplier(s: Supplier) {
  return {
    id: s.id,
    supplierCode: s.supplierCode,
    supplierName: s.supplierName,
    taxCode: s.taxCode,
    phoneNumber: s.phoneNumber,
    email: s.email,
    address: s.address,
    contactPerson: s.contactPerson,
    note: s.note,
    status: s.status as "ACTIVE" | "INACTIVE",
    createdAt: isoVN(s.createdAt),
    updatedAt: isoVN(s.updatedAt),
  };
}

async function withStats(s: Supplier) {
  const stats = (await statsFor([s.id])).get(s.id)!;
  return { ...toSupplier(s), ...stats };
}

export async function findSupplier(id: string): Promise<Supplier> {
  const numeric = /^\d+$/.test(id) ? Number(id) : -1;
  const found = await prisma.supplier.findFirst({ where: { OR: [{ id: numeric }, { supplierCode: id }] } });
  if (!found) throw notFound("SUPP_NOT_FOUND", "Không tìm thấy nhà cung cấp");
  return found;
}

/** SĐT, email, MST không trùng NCC khác. */
async function assertUnique(input: z.infer<typeof supplierSchema>, exceptId?: number) {
  const not = exceptId ? { id: { not: exceptId } } : {};
  if (await prisma.supplier.findFirst({ where: { ...not, phoneNumber: input.phoneNumber } })) {
    throw new HttpError(409, "SUPP_PHONE_DUPLICATED", "Số điện thoại đã thuộc nhà cung cấp khác");
  }
  if (input.email && await prisma.supplier.findFirst({ where: { ...not, email: { equals: input.email, mode: "insensitive" } } })) {
    throw new HttpError(409, "SUPP_EMAIL_DUPLICATED", "Email đã thuộc nhà cung cấp khác");
  }
  if (input.taxCode && await prisma.supplier.findFirst({ where: { ...not, taxCode: input.taxCode } })) {
    throw new HttpError(409, "SUPP_TAX_CODE_DUPLICATED", "Mã số thuế đã thuộc nhà cung cấp khác");
  }
}

const dataOf = (input: z.infer<typeof supplierSchema>): Prisma.SupplierUpdateInput => ({
  supplierName: input.supplierName,
  taxCode: input.taxCode ?? null,
  phoneNumber: input.phoneNumber,
  email: input.email || null,
  address: input.address,
  contactPerson: input.contactPerson ?? null,
  note: input.note ?? null,
});

export const supplierRoutes: Route[] = [
  {
    method: "GET",
    path: "/suppliers",
    permission: "SUPPLIER_VIEW",
    handler: async ({ query }) => {
      const kw = keywordOf(query);
      const status = filterOf(query, "status");
      const rows = await prisma.supplier.findMany({ orderBy: { id: "asc" } });
      const stats = await statsFor(rows.map((s) => s.id));
      const all = rows.map((s) => ({ ...toSupplier(s), ...stats.get(s.id)! }));
      const items = all.filter((s) =>
        (!kw || s.supplierName.toLowerCase().includes(kw) || s.supplierCode.toLowerCase().includes(kw)
          || (s.taxCode ?? "").includes(kw) || s.phoneNumber.includes(kw)
          || (s.contactPerson ?? "").toLowerCase().includes(kw) || s.brands.some((b) => b.toLowerCase().includes(kw)))
        && (!status || s.status === status));
      const summary = {
        total: all.length,
        active: all.filter((s) => s.status === "ACTIVE").length,
        inactive: all.filter((s) => s.status === "INACTIVE").length,
        totalOrders: all.reduce((n, s) => n + s.orderCount, 0),
        totalPurchaseAmount: all.reduce((n, s) => n + s.totalPurchaseAmount, 0),
      };
      return ok({ ...paginate(items, query), summary }, "Lấy danh sách nhà cung cấp thành công");
    },
  },
  {
    method: "GET",
    path: "/suppliers/:id",
    permission: "SUPPLIER_VIEW",
    handler: async ({ params }) => ok(await withStats(await findSupplier(params.id)), "Lấy chi tiết nhà cung cấp thành công"),
  },
  {
    method: "GET",
    path: "/suppliers/:id/products",
    permission: "SUPPLIER_VIEW",
    handler: async ({ params }) => {
      const supplier = await findSupplier(params.id);
      const orders = await prisma.purchaseOrder.findMany({
        where: { supplierId: supplier.id, status: "COMPLETED" },
        orderBy: { confirmedAt: "asc" },
        include: { details: { include: { product: { include: { brand: true } } }, orderBy: { id: "asc" } } },
      });
      const byProduct = new Map<number, Record<string, unknown> & { totalQuantity: number }>();
      for (const order of orders) {
        for (const line of order.details) {
          const prev = byProduct.get(line.productId);
          byProduct.set(line.productId, {
            productId: line.productId,
            sku: line.product.sku,
            productName: line.product.productName,
            brandName: line.product.brand.brandName,
            totalQuantity: (prev?.totalQuantity ?? 0) + line.quantity,
            lastUnitCost: num(line.unitCost),
            lastPurchaseDate: isoVN(order.confirmedAt ?? order.createdAt),
          });
        }
      }
      return ok([...byProduct.values()], "Lấy sản phẩm cung ứng thành công");
    },
  },
  {
    method: "POST",
    path: "/suppliers",
    permission: "SUPPLIER_MANAGE",
    handler: async ({ body }) => {
      const input = parseBody(supplierSchema, body);
      await assertUnique(input);
      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.supplier.create({
          data: { ...(dataOf(input) as Prisma.SupplierCreateInput), supplierCode: `TMP-${Date.now()}`, status: "ACTIVE" },
        });
        return tx.supplier.update({ where: { id: row.id }, data: { supplierCode: `NCC${String(row.id).padStart(3, "0")}` } });
      });
      return ok(await withStats(created), "Thêm nhà cung cấp thành công", 201);
    },
  },
  {
    method: "PUT",
    path: "/suppliers/:id",
    permission: "SUPPLIER_MANAGE",
    handler: async ({ params, body }) => {
      const input = parseBody(supplierSchema, body);
      const target = await findSupplier(params.id);
      await assertUnique(input, target.id);
      const updated = await prisma.supplier.update({ where: { id: target.id }, data: dataOf(input) });
      return ok(await withStats(updated), "Cập nhật nhà cung cấp thành công");
    },
  },
  {
    method: "POST",
    path: "/suppliers/:id/deactivate",
    permission: "SUPPLIER_MANAGE",
    handler: async ({ params, body }) => {
      const input = parseBody(deactivateSchema, body);
      const target = await findSupplier(params.id);
      if (target.status === "INACTIVE") throw new HttpError(409, "SUPP_ALREADY_INACTIVE", "Nhà cung cấp đã ngừng hợp tác");
      const drafts = await prisma.purchaseOrder.count({ where: { supplierId: target.id, status: "DRAFT" } });
      if (drafts > 0 && !input?.acknowledgeDraft) {
        throw new HttpError(409, "SUPP_HAS_DRAFT_ORDERS", `Nhà cung cấp còn ${drafts} phiếu nhập nháp. Xác nhận để vẫn ngừng hợp tác`);
      }
      const updated = await prisma.supplier.update({ where: { id: target.id }, data: { status: "INACTIVE" } });
      return ok(await withStats(updated), "Đã ngừng hợp tác với nhà cung cấp");
    },
  },
  {
    method: "POST",
    path: "/suppliers/:id/activate",
    permission: "SUPPLIER_MANAGE",
    handler: async ({ params }) => {
      const target = await findSupplier(params.id);
      if (target.status === "ACTIVE") throw new HttpError(409, "SUPP_ALREADY_ACTIVE", "Nhà cung cấp đang hợp tác");
      const updated = await prisma.supplier.update({ where: { id: target.id }, data: { status: "ACTIVE" } });
      return ok(await withStats(updated), "Đã khôi phục hợp tác với nhà cung cấp");
    },
  },
];
