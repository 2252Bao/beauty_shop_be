import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  SupplierOrdersQuery,
  SupplierProductsQuery,
  UpdateSupplierInput,
} from "./supplier.schema";

const isUniqueViolation = (e: unknown): boolean => (e as { code?: string } | null)?.code === "P2002";

type SupplierRow = {
  supplierCode: string;
  supplierName: string;
  taxCode: string | null;
  phoneNumber: string;
  email: string | null;
  address: string;
  contactPerson: string | null;
  note: string | null;
  status: string;
};

/** Contract dùng `phone` và `discountNote`; DB lưu `phoneNumber` và `note`. Không lộ id nội bộ. */
const toDto = (s: SupplierRow) => ({
  supplierCode: s.supplierCode,
  supplierName: s.supplierName,
  taxCode: s.taxCode,
  phone: s.phoneNumber,
  email: s.email,
  address: s.address,
  contactPerson: s.contactPerson,
  discountNote: s.note,
  status: s.status,
});

const DUPLICATED_MESSAGE = "Số điện thoại, mã số thuế hoặc email đã tồn tại";

export class SupplierService {
  private async findOrThrow(supplierCode: string) {
    const row = await prisma.supplier.findUnique({ where: { supplierCode } });
    if (!row) throw new AppError(404, "SUPP_NOT_FOUND", "Không tìm thấy nhà cung cấp");
    return row;
  }

  // ───────── UC-SUPP-01, 05: danh sách + tìm kiếm ─────────
  async getSuppliers(query: ListSuppliersQuery) {
    const { page, pageSize } = query;
    const where: Prisma.SupplierWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { supplierName: { contains: query.keyword, mode: "insensitive" } },
              { supplierCode: { contains: query.keyword, mode: "insensitive" } },
              { phoneNumber: { contains: query.keyword } },
              { taxCode: { contains: query.keyword } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      prisma.supplier.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: { supplierCode: "asc" } }),
      prisma.supplier.count({ where }),
    ]);

    // activeProductCount: số sản phẩm đang kinh doanh đã nhập từ NCC (tính trên phiếu đã ghi nhận)
    const counts = new Map<number, Set<number>>();
    if (rows.length > 0) {
      const lines = await prisma.purchaseOrderDetail.findMany({
        where: { po: { supplierId: { in: rows.map((r) => r.id) }, status: "COMPLETED" }, product: { status: "ACTIVE" } },
        select: { productId: true, po: { select: { supplierId: true } } },
      });
      for (const l of lines) {
        const set = counts.get(l.po.supplierId) ?? new Set<number>();
        set.add(l.productId);
        counts.set(l.po.supplierId, set);
      }
    }

    const items = rows.map((r) => ({
      supplierCode: r.supplierCode,
      supplierName: r.supplierName,
      phone: r.phoneNumber,
      email: r.email,
      address: r.address,
      activeProductCount: counts.get(r.id)?.size ?? 0,
      status: r.status,
    }));
    return { items, page, pageSize, totalItems };
  }

  // ───────── UC-SUPP-04 ─────────
  async getSupplierByCode(supplierCode: string) {
    return toDto(await this.findOrThrow(supplierCode));
  }

  /** SĐT, MST, email không được trùng nhà cung cấp khác (một mã lỗi chung SUPP_DUPLICATED). */
  private async assertUnique(data: { phone?: string; taxCode?: string | null; email?: string | null }, exceptId?: number) {
    const or: Prisma.SupplierWhereInput[] = [];
    if (data.phone) or.push({ phoneNumber: data.phone });
    if (data.taxCode) or.push({ taxCode: data.taxCode });
    if (data.email) or.push({ email: data.email });
    if (or.length === 0) return;

    const dup = await prisma.supplier.findFirst({
      where: { OR: or, ...(exceptId !== undefined ? { id: { not: exceptId } } : {}) },
    });
    if (dup) {
      const field =
        data.phone && dup.phoneNumber === data.phone ? "phone" : data.taxCode && dup.taxCode === data.taxCode ? "taxCode" : "email";
      throw new AppError(409, "SUPP_DUPLICATED", DUPLICATED_MESSAGE, field);
    }
  }

  /** Mã NCC do hệ thống sinh: NCC0001, NCC0002... `offset` dùng khi retry vì trùng mã. */
  private async nextCode(offset: number) {
    const last = await prisma.supplier.findFirst({ orderBy: { id: "desc" }, select: { supplierCode: true } });
    const n = last ? parseInt(last.supplierCode.replace(/\D/g, ""), 10) || 0 : 0;
    return `NCC${String(n + 1 + offset).padStart(4, "0")}`;
  }

  // ───────── UC-SUPP-02 ─────────
  async createSupplier(input: CreateSupplierInput, ctx: AuditContext) {
    await this.assertUnique({ phone: input.phone, taxCode: input.taxCode, email: input.email });

    for (let attempt = 0; attempt < 5; attempt++) {
      const supplierCode = await this.nextCode(attempt);
      try {
        return await prisma.$transaction(async (tx) => {
          const row = await tx.supplier.create({
            data: {
              supplierCode,
              supplierName: input.supplierName,
              taxCode: input.taxCode ?? null,
              phoneNumber: input.phone,
              email: input.email ?? null,
              address: input.address,
              contactPerson: input.contactPerson ?? null,
              note: input.discountNote ?? null,
            },
          });
          await writeAudit(tx, ctx, {
            action: "CREATE_SUPPLIER",
            module: "SUPPLIER",
            entityType: "SUPPLIER",
            entityId: row.id,
            details: { after: row },
          });
          return toDto(row);
        });
      } catch (error) {
        if (isUniqueViolation(error)) continue; // trùng mã do tạo đồng thời → thử mã kế tiếp
        throw error;
      }
    }
    throw new AppError(409, "SUPP_DUPLICATED", "Không tạo được mã nhà cung cấp, vui lòng thử lại");
  }

  // ───────── UC-SUPP-03 ─────────
  async updateSupplier(supplierCode: string, input: UpdateSupplierInput, ctx: AuditContext) {
    const before = await this.findOrThrow(supplierCode);

    await this.assertUnique(
      {
        phone: input.phone !== undefined && input.phone !== before.phoneNumber ? input.phone : undefined,
        taxCode: input.taxCode !== undefined && input.taxCode !== before.taxCode ? input.taxCode : undefined,
        email: input.email !== undefined && input.email !== before.email ? input.email : undefined,
      },
      before.id,
    );

    return prisma.$transaction(async (tx) => {
      const row = await tx.supplier.update({
        where: { id: before.id },
        data: {
          ...(input.supplierName !== undefined ? { supplierName: input.supplierName } : {}),
          ...(input.taxCode !== undefined ? { taxCode: input.taxCode } : {}),
          ...(input.phone !== undefined ? { phoneNumber: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
          ...(input.discountNote !== undefined ? { note: input.discountNote } : {}),
        },
      });
      await writeAudit(tx, ctx, {
        action: "UPDATE_SUPPLIER",
        module: "SUPPLIER",
        entityType: "SUPPLIER",
        entityId: before.id,
        details: { before, after: row },
      });
      return toDto(row);
    });
  }

  // ───────── UC-SUPP-06, 09: ngừng hợp tác / khôi phục ─────────
  /** Còn phiếu nhập nháp (chưa hoàn tất) thì không được ngừng hợp tác. */
  async deactivateSupplier(supplierCode: string, ctx: AuditContext) {
    const before = await this.findOrThrow(supplierCode);
    if (before.status === "INACTIVE") return { supplierCode: before.supplierCode, status: before.status };

    const pending = await prisma.purchaseOrder.count({ where: { supplierId: before.id, status: "DRAFT" } });
    if (pending > 0) {
      throw new AppError(409, "SUPP_HAS_PENDING_ORDERS", "Không thể ngừng hợp tác do NCC vẫn còn đơn nhập chưa hoàn tất nghiệm thu");
    }
    return this.setStatus(before.id, before.supplierCode, "INACTIVE", "DEACTIVATE_SUPPLIER", ctx);
  }

  async restoreSupplier(supplierCode: string, ctx: AuditContext) {
    const before = await this.findOrThrow(supplierCode);
    if (before.status === "ACTIVE") return { supplierCode: before.supplierCode, status: before.status };
    return this.setStatus(before.id, before.supplierCode, "ACTIVE", "RESTORE_SUPPLIER", ctx);
  }

  private setStatus(id: number, supplierCode: string, status: "ACTIVE" | "INACTIVE", action: string, ctx: AuditContext) {
    return prisma.$transaction(async (tx) => {
      const row = await tx.supplier.update({ where: { id }, data: { status } });
      await writeAudit(tx, ctx, { action, module: "SUPPLIER", entityType: "SUPPLIER", entityId: id });
      return { supplierCode, status: row.status };
    });
  }

  // ───────── UC-SUPP-07: lịch sử nhập hàng của NCC ─────────
  async getSupplierPurchaseOrders(supplierCode: string, query: SupplierOrdersQuery) {
    const supplier = await this.findOrThrow(supplierCode);
    const { page, pageSize } = query;
    const where: Prisma.PurchaseOrderWhereInput = {
      supplierId: supplier.id,
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, totalItems] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { id: "desc" },
        include: { creator: { select: { fullName: true } } },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);
    const items = rows.map((r) => ({
      poCode: r.poCode,
      createdAt: r.createdAt,
      createdBy: r.creator.fullName,
      totalAmount: Number(r.totalAmount),
      status: r.status,
    }));
    return { items, page, pageSize, totalItems };
  }

  // ───────── UC-SUPP-08: sản phẩm do NCC cung cấp ─────────
  /** Sản phẩm đang kinh doanh đã nhập từ NCC (phiếu đã ghi nhận), kèm giá nhập gần nhất. */
  async getSupplierProducts(supplierCode: string, query: SupplierProductsQuery) {
    const supplier = await this.findOrThrow(supplierCode);
    const { page, pageSize } = query;

    const lines = await prisma.purchaseOrderDetail.findMany({
      where: {
        po: { supplierId: supplier.id, status: "COMPLETED" },
        product: {
          status: "ACTIVE",
          ...(query.keyword ? { productName: { contains: query.keyword, mode: "insensitive" } } : {}),
        },
      },
      select: {
        productId: true,
        unitCost: true,
        product: { select: { sku: true, productName: true, unit: true, category: { select: { categoryName: true } } } },
      },
      orderBy: [{ po: { confirmedAt: "desc" } }, { id: "desc" }], // mới nhất trước → dòng đầu của mỗi sản phẩm là lần nhập gần nhất
    });

    const byProduct = new Map<
      number,
      { sku: string; productName: string; categoryName: string; unit: string; lastCostPrice: number }
    >();
    for (const l of lines) {
      if (!byProduct.has(l.productId)) {
        byProduct.set(l.productId, {
          sku: l.product.sku,
          productName: l.product.productName,
          categoryName: l.product.category.categoryName,
          unit: l.product.unit,
          lastCostPrice: Number(l.unitCost),
        });
      }
    }
    const all = Array.from(byProduct.values()).sort((a, b) => a.productName.localeCompare(b.productName, "vi"));
    return { items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalItems: all.length };
  }
}
