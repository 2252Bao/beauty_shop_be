import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateProductInput, ListProductsQuery, UpdateProductInput } from "./product.schema";

const include = {
  category: { select: { categoryCode: true, categoryName: true } },
  brand: { select: { brandCode: true, brandName: true } },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof include }>;

/**
 * Dữ liệu trả ra theo contract: định danh bằng sku / categoryCode / brandCode, không lộ id nội bộ.
 * Tiền và thuế là Decimal trong DB nhưng contract quy định kiểu SỐ nên đổi sang number.
 */
const toDto = (p: ProductRow) => ({
  sku: p.sku,
  barcode: p.barcode,
  productName: p.productName,
  categoryCode: p.category.categoryCode,
  categoryName: p.category.categoryName,
  brandCode: p.brand.brandCode,
  brandName: p.brand.brandName,
  unit: p.unit,
  volume: p.volume,
  skinType: p.skinType,
  retailPrice: Number(p.retailPrice),
  taxRate: Number(p.taxRate),
  minStockAlert: p.minStockAlert,
  description: p.description,
  imageUrl: p.imageUrl,
  isSellable: p.isSellable,
  status: p.status,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

export class ProductService {
  async getProducts(query: ListProductsQuery) {
    const { page, pageSize } = query;
    const where: Prisma.ProductWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.categoryCode ? { category: { categoryCode: query.categoryCode } } : {}),
      ...(query.brandCode ? { brand: { brandCode: query.brandCode } } : {}),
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

    const [rows, totalItems] = await Promise.all([
      prisma.product.findMany({
        where,
        include,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { productName: "asc" },
      }),
      prisma.product.count({ where }),
    ]);

    return { items: rows.map(toDto), page, pageSize, totalItems };
  }

  private async findOrThrow(sku: string) {
    const row = await prisma.product.findUnique({ where: { sku }, include });
    if (!row) throw new AppError(404, "PROD_NOT_FOUND", "Không tìm thấy sản phẩm");
    return row;
  }

  async getProductBySku(sku: string) {
    return toDto(await this.findOrThrow(sku));
  }

  /** Danh mục phải tồn tại và đang ACTIVE mới gán được cho sản phẩm. Trả về id nội bộ. */
  private async resolveCategoryId(categoryCode: string) {
    const c = await prisma.category.findUnique({ where: { categoryCode } });
    if (!c) throw new AppError(422, "PROD_CATEGORY_INVALID", "Danh mục không tồn tại", "categoryCode");
    if (c.status !== "ACTIVE") throw new AppError(422, "PROD_CATEGORY_INVALID", "Danh mục đã ngừng sử dụng", "categoryCode");
    return c.id;
  }

  private async resolveBrandId(brandCode: string) {
    const b = await prisma.brand.findUnique({ where: { brandCode } });
    if (!b) throw new AppError(422, "PROD_BRAND_INVALID", "Thương hiệu không tồn tại", "brandCode");
    if (b.status !== "ACTIVE") throw new AppError(422, "PROD_BRAND_INVALID", "Thương hiệu đã ngừng sử dụng", "brandCode");
    return b.id;
  }

  private async assertSkuFree(sku: string) {
    const dup = await prisma.product.findUnique({ where: { sku } });
    if (dup) throw new AppError(409, "PROD_SKU_DUPLICATED", "SKU đã tồn tại", "sku");
  }

  private async assertBarcodeFree(barcode: string, exceptId?: number) {
    const dup = await prisma.product.findUnique({ where: { barcode } });
    if (dup && dup.id !== exceptId) throw new AppError(409, "PROD_BARCODE_DUPLICATED", "Mã vạch đã tồn tại", "barcode");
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

  async createProduct(input: CreateProductInput, ctx: AuditContext) {
    const { categoryCode, brandCode, ...rest } = input;
    const categoryId = await this.resolveCategoryId(categoryCode);
    const brandId = await this.resolveBrandId(brandCode);
    await this.assertSkuFree(rest.sku);
    if (rest.barcode) await this.assertBarcodeFree(rest.barcode);

    return prisma.$transaction(async (tx) => {
      const row = await tx.product.create({ data: { ...rest, categoryId, brandId }, include });
      await writeAudit(tx, ctx, {
        action: "CREATE_PRODUCT",
        module: "PRODUCT",
        entityType: "PRODUCT",
        entityId: row.id,
        details: { after: input },
      });
      return toDto(row);
    });
  }

  async updateProduct(sku: string, input: UpdateProductInput, ctx: AuditContext) {
    const before = await this.findOrThrow(sku);

    // Giá trị hiện tại theo "ngôn ngữ" của API (categoryCode / brandCode thay vì id)
    const current: Record<string, unknown> = {
      ...before,
      categoryCode: before.category.categoryCode,
      brandCode: before.brand.brandCode,
    };
    // Chỉ giữ trường thực sự đổi (so sánh dạng chuỗi để Decimal == number)
    const changed = Object.entries(input).filter(([k, v]) => String(current[k] ?? null) !== String(v ?? null));
    if (changed.length === 0) return toDto(before);

    const { categoryCode, brandCode, ...rest } = Object.fromEntries(changed) as UpdateProductInput;

    if (rest.unit !== undefined && (await this.hasTransactions(before.id))) {
      throw new AppError(409, "PROD_UNIT_LOCKED", "Sản phẩm đã phát sinh giao dịch, không thể đổi đơn vị tính", "unit");
    }
    const categoryId = categoryCode !== undefined ? await this.resolveCategoryId(categoryCode) : undefined;
    const brandId = brandCode !== undefined ? await this.resolveBrandId(brandCode) : undefined;
    if (rest.barcode) await this.assertBarcodeFree(rest.barcode, before.id);

    return prisma.$transaction(async (tx) => {
      const row = await tx.product.update({
        where: { id: before.id },
        data: {
          ...rest,
          ...(categoryId !== undefined ? { categoryId } : {}),
          ...(brandId !== undefined ? { brandId } : {}),
        },
        include,
      });
      await writeAudit(tx, ctx, {
        action: "UPDATE_PRODUCT",
        module: "PRODUCT",
        entityType: "PRODUCT",
        entityId: before.id,
        details: Object.fromEntries(changed.map(([k, v]) => [k, { from: current[k] ?? null, to: v }])),
      });
      return toDto(row);
    });
  }

  /** Ngừng kinh doanh / kinh doanh lại. Không xóa dữ liệu; tồn còn lại xử lý qua nghiệp vụ kho. */
  async setStatus(sku: string, status: "ACTIVE" | "DISCONTINUED", ctx: AuditContext) {
    const before = await this.findOrThrow(sku);
    if (before.status === status) return toDto(before);
    return prisma.$transaction(async (tx) => {
      const row = await tx.product.update({ where: { id: before.id }, data: { status }, include });
      if (status === "DISCONTINUED") {
        const batches = await tx.batch.findMany({
          where: { productId: before.id, onHandQty: { gt: 0 }, lockedByCheckId: null },
          select: { id: true, expDate: true, onHandQty: true, blockedQty: true, costPrice: true },
          orderBy: [{ expDate: "asc" }, { id: "asc" }],
        });
        const items = batches
          .map((batch) => ({
            batch,
            quantity: batch.onHandQty - batch.blockedQty,
          }))
          .filter((item) => item.quantity > 0);
        if (items.length > 0) {
          const disposalCode = `DISP${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}${String(Date.now()).slice(-6)}`;
          const disposal = await tx.disposalRequest.create({
            data: {
              disposalCode,
              reasonCode: "DISCONTINUED_PRODUCT",
              reason: `Tự động chuyển tồn còn lại sang xuất hủy khi ngừng kinh doanh SKU ${sku}`,
              status: "WAITING_APPROVAL",
              requestedBy: ctx.userId,
              details: {
                create: items.map(({ batch, quantity }) => ({
                  batchId: batch.id,
                  quantity,
                  blockedAddedQty: quantity,
                  unitCost: batch.costPrice,
                  itemReason: "Ngừng kinh doanh sản phẩm",
                })),
              },
            },
          });
          for (const { batch, quantity } of items) {
            await tx.batch.update({
              where: { id: batch.id },
              data: { blockedQty: { increment: quantity } },
            });
          }
          await writeAudit(tx, ctx, {
            action: "CREATE_AUTO_DISPOSAL",
            module: "DISPOSAL",
            entityType: "DisposalRequest",
            entityId: disposal.id,
            details: { sku, disposalCode, totalLines: items.length },
          });
        }
      }
      await writeAudit(tx, ctx, {
        action: status === "ACTIVE" ? "REACTIVATE_PRODUCT" : "DISCONTINUE_PRODUCT",
        module: "PRODUCT",
        entityType: "PRODUCT",
        entityId: before.id,
      });
      return toDto(row);
    });
  }
}
