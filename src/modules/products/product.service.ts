import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateProductInput, ListProductsQuery, UpdateProductInput } from "./product.schema";

const include = {
  category: { select: { id: true, categoryCode: true, categoryName: true } },
  brand: { select: { id: true, brandCode: true, brandName: true } },
} satisfies Prisma.ProductInclude;

export class ProductService {
  async getProducts(query: ListProductsQuery) {
    const { page, pageSize } = query;
    const where: Prisma.ProductWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...(query.keyword
        ? {
            OR: [
              { sku: { contains: query.keyword, mode: "insensitive" } },
              { productName: { contains: query.keyword, mode: "insensitive" } },
              { barcode: { contains: query.keyword } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      prisma.product.findMany({
        where,
        include,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { productName: "asc" },
      }),
      prisma.product.count({ where }),
    ]);

    return { items, page, pageSize, totalItems };
  }

  async getProductById(id: number) {
    const row = await prisma.product.findUnique({ where: { id }, include });
    if (!row) throw new AppError(404, "PRD_NOT_FOUND", "Không tìm thấy sản phẩm");
    return row;
  }

  /** Danh mục/thương hiệu phải tồn tại và đang ACTIVE mới gán được cho sản phẩm. */
  private async assertRefsUsable(refs: { categoryId?: number; brandId?: number }) {
    if (refs.categoryId !== undefined) {
      const c = await prisma.category.findUnique({ where: { id: refs.categoryId } });
      if (!c) throw new AppError(400, "PRD_CATEGORY_NOT_FOUND", "Danh mục không tồn tại", "categoryId");
      if (c.status !== "ACTIVE") throw new AppError(400, "PRD_CATEGORY_INACTIVE", "Danh mục đã ngừng sử dụng", "categoryId");
    }
    if (refs.brandId !== undefined) {
      const b = await prisma.brand.findUnique({ where: { id: refs.brandId } });
      if (!b) throw new AppError(400, "PRD_BRAND_NOT_FOUND", "Thương hiệu không tồn tại", "brandId");
      if (b.status !== "ACTIVE") throw new AppError(400, "PRD_BRAND_INACTIVE", "Thương hiệu đã ngừng sử dụng", "brandId");
    }
  }

  private async assertUnique(data: { sku?: string; barcode?: string | null }, exceptId?: number) {
    if (data.sku) {
      const dup = await prisma.product.findUnique({ where: { sku: data.sku } });
      if (dup && dup.id !== exceptId) throw new AppError(409, "PRD_SKU_DUPLICATED", "SKU đã tồn tại", "sku");
    }
    if (data.barcode) {
      const dup = await prisma.product.findUnique({ where: { barcode: data.barcode } });
      if (dup && dup.id !== exceptId) throw new AppError(409, "PRD_BARCODE_DUPLICATED", "Mã vạch đã tồn tại", "barcode");
    }
  }

  /** Đã phát sinh lô, phiếu nhập hoặc hóa đơn thì không được đổi đơn vị tính (UC01 - 5b). */
  private async hasTransactions(productId: number) {
    const [batches, poLines, orderLines] = await Promise.all([
      prisma.batch.count({ where: { productId } }),
      prisma.purchaseOrderDetail.count({ where: { productId } }),
      prisma.orderDetail.count({ where: { productId } }),
    ]);
    return batches + poLines + orderLines > 0;
  }

  async createProduct(data: CreateProductInput, ctx: AuditContext) {
    await this.assertRefsUsable({ categoryId: data.categoryId, brandId: data.brandId });
    await this.assertUnique(data);
    return prisma.$transaction(async (tx) => {
      const row = await tx.product.create({ data: data as any, include });
      await writeAudit(tx, ctx, {
        action: "CREATE_PRODUCT",
        module: "PRODUCT",
        entityType: "PRODUCT",
        entityId: row.id,
        details: { after: data },
      });
      return row;
    });
  }

  async updateProduct(id: number, input: UpdateProductInput, ctx: AuditContext) {
    const before = await this.getProductById(id);
    const beforeRec = before as unknown as Record<string, unknown>;

    // Chỉ giữ trường thực sự đổi (so sánh dạng chuỗi để Decimal == number).
    const changed = Object.entries(input).filter(([k, v]) => String(beforeRec[k] ?? null) !== String(v ?? null));
    if (changed.length === 0) return before;
    const data = Object.fromEntries(changed) as UpdateProductInput;

    if (data.unit !== undefined && (await this.hasTransactions(id))) {
      throw new AppError(409, "PRD_UNIT_LOCKED", "Sản phẩm đã phát sinh giao dịch, không thể đổi đơn vị tính", "unit");
    }
    await this.assertRefsUsable({ categoryId: data.categoryId, brandId: data.brandId });
    await this.assertUnique(data, id);

    return prisma.$transaction(async (tx) => {
      const row = await tx.product.update({ where: { id }, data, include });
      await writeAudit(tx, ctx, {
        action: "UPDATE_PRODUCT",
        module: "PRODUCT",
        entityType: "PRODUCT",
        entityId: id,
        details: Object.fromEntries(changed.map(([k, v]) => [k, { from: beforeRec[k] ?? null, to: v }])),
      });
      return row;
    });
  }

  /** Ngừng kinh doanh / kinh doanh lại. Không xóa dữ liệu; tồn còn lại xử lý qua nghiệp vụ kho. */
  async setStatus(id: number, status: "ACTIVE" | "DISCONTINUED", ctx: AuditContext) {
    const before = await this.getProductById(id);
    if (before.status === status) return before;
    return prisma.$transaction(async (tx) => {
      const row = await tx.product.update({ where: { id }, data: { status }, include });
      await writeAudit(tx, ctx, {
        action: status === "ACTIVE" ? "REACTIVATE_PRODUCT" : "DISCONTINUE_PRODUCT",
        module: "PRODUCT",
        entityType: "PRODUCT",
        entityId: id,
      });
      return row;
    });
  }
}
