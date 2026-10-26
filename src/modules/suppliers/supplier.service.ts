import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import { dateOnly } from "../../utils/date";
import type { CreateSupplierInput, ListSuppliersQuery, UpdateSupplierInput } from "./supplier.schema";

const isUniqueViolation = (e: unknown): boolean => (e as { code?: string } | null)?.code === "P2002";

export class SupplierService {
  async getSuppliers(query: ListSuppliersQuery) {
    const { page, pageSize } = query;
    const where: Prisma.SupplierWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { supplierCode: { contains: query.keyword, mode: "insensitive" } },
              { supplierName: { contains: query.keyword, mode: "insensitive" } },
              { phoneNumber: { contains: query.keyword } },
              { taxCode: { contains: query.keyword } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      prisma.supplier.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { supplierCode: "asc" },
        include: { _count: { select: { purchaseOrders: true } } },
      }),
      prisma.supplier.count({ where }),
    ]);
    return { items, page, pageSize, totalItems };
  }

  async getSupplierById(id: number) {
    const row = await prisma.supplier.findUnique({
      where: { id },
      include: { _count: { select: { purchaseOrders: true } } },
    });
    if (!row) throw new AppError(404, "SUP_NOT_FOUND", "Không tìm thấy nhà cung cấp");
    return row;
  }

  private async assertUnique(
    data: { phoneNumber?: string; taxCode?: string | null; email?: string | null },
    exceptId?: number,
  ) {
    const check = async (
      value: string | null | undefined,
      find: (v: string) => Promise<{ id: number } | null>,
      errorCode: string,
      message: string,
      field: string,
    ) => {
      if (!value) return;
      const dup = await find(value);
      if (dup && dup.id !== exceptId) throw new AppError(409, errorCode, message, field);
    };
    await check(data.phoneNumber, (v) => prisma.supplier.findUnique({ where: { phoneNumber: v } }), "SUP_PHONE_DUPLICATED", "Số điện thoại đã tồn tại", "phoneNumber");
    await check(data.taxCode, (v) => prisma.supplier.findUnique({ where: { taxCode: v } }), "SUP_TAXCODE_DUPLICATED", "Mã số thuế đã tồn tại", "taxCode");
    await check(data.email, (v) => prisma.supplier.findUnique({ where: { email: v } }), "SUP_EMAIL_DUPLICATED", "Email đã tồn tại", "email");
  }

  /** Mã NCC do hệ thống sinh: NCC001, NCC002... (DATABASE.md). `offset` dùng khi retry vì trùng mã. */
  private async nextCode(offset: number) {
    const last = await prisma.supplier.findFirst({ orderBy: { id: "desc" }, select: { supplierCode: true } });
    const n = last ? parseInt(last.supplierCode.replace(/\D/g, ""), 10) || 0 : 0;
    return `NCC${String(n + 1 + offset).padStart(3, "0")}`;
  }

  async createSupplier(data: CreateSupplierInput, ctx: AuditContext) {
    await this.assertUnique(data);
    for (let attempt = 0; attempt < 5; attempt++) {
      const supplierCode = await this.nextCode(attempt);
      try {
        return await prisma.$transaction(async (tx) => {
          const row = await tx.supplier.create({ data: { ...data, supplierCode } });
          await writeAudit(tx, ctx, {
            action: "CREATE_SUPPLIER",
            module: "SUPPLIER",
            entityType: "SUPPLIER",
            entityId: row.id,
            details: { after: row },
          });
          return row;
        });
      } catch (error) {
        if (isUniqueViolation(error)) continue; // trùng mã do tạo đồng thời → thử mã kế tiếp
        throw error;
      }
    }
    throw new AppError(409, "SUP_CODE_CONFLICT", "Không tạo được mã nhà cung cấp, vui lòng thử lại");
  }

  async updateSupplier(id: number, input: UpdateSupplierInput, ctx: AuditContext) {
    const before = await this.getSupplierById(id);
    const beforeRec = before as unknown as Record<string, unknown>;

    const changed = Object.entries(input).filter(([k, v]) => String(beforeRec[k] ?? null) !== String(v ?? null));
    if (changed.length === 0) return before;
    const data = Object.fromEntries(changed) as UpdateSupplierInput;

    await this.assertUnique(data, id);
    return prisma.$transaction(async (tx) => {
      const row = await tx.supplier.update({ where: { id }, data });
      await writeAudit(tx, ctx, {
        action: "UPDATE_SUPPLIER",
        module: "SUPPLIER",
        entityType: "SUPPLIER",
        entityId: id,
        details: Object.fromEntries(changed.map(([k, v]) => [k, { from: beforeRec[k] ?? null, to: v }])),
      });
      return row;
    });
  }

  /** Ngừng hợp tác: không chọn được cho phiếu nhập mới, lịch sử nhập cũ vẫn giữ. */
  async deactivateSupplier(id: number, ctx: AuditContext) {
    const before = await this.getSupplierById(id);
    if (before.status === "INACTIVE") return before;
    return prisma.$transaction(async (tx) => {
      const row = await tx.supplier.update({ where: { id }, data: { status: "INACTIVE" } });
      await writeAudit(tx, ctx, {
        action: "DEACTIVATE_SUPPLIER",
        module: "SUPPLIER",
        entityType: "SUPPLIER",
        entityId: id,
      });
      return row;
    });
  }

  /** SUPP-02: sản phẩm đã nhập từ nhà cung cấp này (tính trên các phiếu đã hoàn tất). */
  async getSupplierProducts(id: number) {
    const supplier = await this.getSupplierById(id);
    const lines = await prisma.purchaseOrderDetail.findMany({
      where: { po: { supplierId: id, status: "COMPLETED" } },
      select: {
        productId: true,
        quantity: true,
        unitCost: true,
        product: { select: { sku: true, productName: true, unit: true } },
        po: { select: { confirmedAt: true } },
      },
      orderBy: [{ po: { confirmedAt: "desc" } }, { id: "desc" }], // mới nhất trước
    });

    const byProduct = new Map<
      number,
      {
        productId: number;
        sku: string;
        productName: string;
        unit: string;
        importCount: number;
        totalQuantity: number;
        lastImportDate: string | null;
        lastUnitCost: Prisma.Decimal;
      }
    >();
    for (const l of lines) {
      const cur = byProduct.get(l.productId);
      if (cur) {
        cur.importCount += 1;
        cur.totalQuantity += l.quantity;
      } else {
        byProduct.set(l.productId, {
          productId: l.productId,
          sku: l.product.sku,
          productName: l.product.productName,
          unit: l.product.unit,
          importCount: 1,
          totalQuantity: l.quantity,
          lastImportDate: l.po.confirmedAt ? dateOnly(l.po.confirmedAt) : null,
          lastUnitCost: l.unitCost,
        });
      }
    }

    return {
      supplier: { id: supplier.id, supplierCode: supplier.supplierCode, supplierName: supplier.supplierName },
      items: Array.from(byProduct.values()).sort((a, b) => a.productName.localeCompare(b.productName, "vi")),
    };
  }
}
