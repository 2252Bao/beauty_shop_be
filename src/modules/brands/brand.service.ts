import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateBrandInput, ListBrandsQuery, UpdateBrandInput } from "./brand.schema";

const withUsage = { _count: { select: { products: true, promotionBrands: true } } } as const;

type BrandRow = { brandCode: string; brandName: string; description: string | null; status: string };

/** Dữ liệu trả ra theo contract: định danh bằng brandCode, không lộ id nội bộ. */
const toDto = (c: BrandRow, productCount?: number) => ({
  brandCode: c.brandCode,
  brandName: c.brandName,
  description: c.description,
  status: c.status,
  ...(productCount === undefined ? {} : { productCount }),
});

export class BrandService {
  async getBrands(query: ListBrandsQuery) {
    const { page, pageSize } = query;
    const where: Prisma.BrandWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { brandCode: { contains: query.keyword, mode: "insensitive" } },
              { brandName: { contains: query.keyword, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      prisma.brand.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { brandCode: "asc" },
        include: withUsage,
      }),
      prisma.brand.count({ where }),
    ]);

    return { items: rows.map((r) => toDto(r, r._count.products)), page, pageSize, totalItems };
  }

  private async findOrThrow(brandCode: string) {
    const row = await prisma.brand.findUnique({ where: { brandCode }, include: withUsage });
    if (!row) throw new AppError(404, "PROD_BRAND_NOT_FOUND", "Không tìm thấy thương hiệu");
    return row;
  }

  async getBrandByCode(brandCode: string) {
    const row = await this.findOrThrow(brandCode);
    return toDto(row, row._count.products);
  }

  async createBrand(data: CreateBrandInput, ctx: AuditContext) {
    const dup = await prisma.brand.findUnique({ where: { brandCode: data.brandCode } });
    if (dup) throw new AppError(409, "PROD_BRAND_DUPLICATED", "Mã thương hiệu đã tồn tại", "brandCode");

    return prisma.$transaction(async (tx) => {
      const row = await tx.brand.create({ data });
      await writeAudit(tx, ctx, {
        action: "CREATE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: row.id,
        details: { after: row },
      });
      return toDto(row, 0);
    });
  }

  async updateBrand(brandCode: string, data: UpdateBrandInput, ctx: AuditContext) {
    const before = await this.findOrThrow(brandCode);
    return prisma.$transaction(async (tx) => {
      const row = await tx.brand.update({ where: { id: before.id }, data });
      await writeAudit(tx, ctx, {
        action: "UPDATE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: before.id,
        details: { before, after: row },
      });
      return toDto(row, before._count.products);
    });
  }

  /** Ngừng sử dụng (UC02 - 1b): không chọn được cho sản phẩm mới, liên kết cũ vẫn giữ. */
  async deactivateBrand(brandCode: string, ctx: AuditContext) {
    const before = await this.findOrThrow(brandCode);
    if (before.status === "INACTIVE") return toDto(before, before._count.products);
    return prisma.$transaction(async (tx) => {
      const row = await tx.brand.update({ where: { id: before.id }, data: { status: "INACTIVE" } });
      await writeAudit(tx, ctx, {
        action: "DEACTIVATE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: before.id,
      });
      return toDto(row, before._count.products);
    });
  }

  /** Chỉ xóa được khi chưa được tham chiếu (UC02 - 1c). */
  async deleteBrand(brandCode: string, ctx: AuditContext) {
    const before = await this.findOrThrow(brandCode);
    if (before._count.products > 0 || before._count.promotionBrands > 0) {
      throw new AppError(
        409,
        "PROD_BRAND_IN_USE",
        "Thương hiệu đã được sử dụng, hãy ngừng sử dụng hoặc chuyển sản phẩm sang thương hiệu khác",
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.brand.delete({ where: { id: before.id } });
      await writeAudit(tx, ctx, {
        action: "DELETE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: before.id,
        details: { before },
      });
    });
  }
}
