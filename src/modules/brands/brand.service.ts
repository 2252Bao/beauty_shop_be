import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateBrandInput, ListBrandsQuery, UpdateBrandInput } from "./brand.schema";

const usageCount = { _count: { select: { products: true, promotionBrands: true } } } as const;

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

    const [items, totalItems] = await Promise.all([
      prisma.brand.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { brandCode: "asc" },
        include: usageCount,
      }),
      prisma.brand.count({ where }),
    ]);

    return { items, page, pageSize, totalItems };
  }

  async getBrandById(id: number) {
    const row = await prisma.brand.findUnique({ where: { id }, include: usageCount });
    if (!row) throw new AppError(404, "BRD_NOT_FOUND", "Không tìm thấy thương hiệu");
    return row;
  }

  private async assertCodeFree(brandCode: string, exceptId?: number) {
    const dup = await prisma.brand.findUnique({ where: { brandCode } });
    if (dup && dup.id !== exceptId) {
      throw new AppError(409, "BRD_CODE_DUPLICATED", "Mã thương hiệu đã tồn tại", "brandCode");
    }
  }

  async createBrand(data: CreateBrandInput, ctx: AuditContext) {
    await this.assertCodeFree(data.brandCode);
    return prisma.$transaction(async (tx) => {
      const row = await tx.brand.create({ data: data as any });
      await writeAudit(tx, ctx, {
        action: "CREATE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: row.id,
        details: { after: row },
      });
      return row;
    });
  }

  async updateBrand(id: number, data: UpdateBrandInput, ctx: AuditContext) {
    const before = await this.getBrandById(id);
    if (data.brandCode) await this.assertCodeFree(data.brandCode, id);
    return prisma.$transaction(async (tx) => {
      const row = await tx.brand.update({ where: { id }, data });
      await writeAudit(tx, ctx, {
        action: "UPDATE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: id,
        details: { before, after: row },
      });
      return row;
    });
  }

  /** Ngừng sử dụng (UC02 - 1b): không còn chọn được cho sản phẩm mới, liên kết cũ vẫn giữ. */
  async deactivateBrand(id: number, ctx: AuditContext) {
    const before = await this.getBrandById(id);
    if (before.status === "INACTIVE") return before;
    return prisma.$transaction(async (tx) => {
      const row = await tx.brand.update({ where: { id }, data: { status: "INACTIVE" } });
      await writeAudit(tx, ctx, {
        action: "DEACTIVATE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: id,
      });
      return row;
    });
  }

  /** Chỉ xóa được khi chưa được tham chiếu (UC02 - 1c). */
  async deleteBrand(id: number, ctx: AuditContext) {
    const before = await this.getBrandById(id);
    if (before._count.products > 0 || before._count.promotionBrands > 0) {
      throw new AppError(
        409,
        "BRD_IN_USE",
        "Thương hiệu đã được sử dụng, hãy ngừng sử dụng hoặc chuyển sản phẩm sang thương hiệu khác",
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.brand.delete({ where: { id } });
      await writeAudit(tx, ctx, {
        action: "DELETE_BRAND",
        module: "PRODUCT",
        entityType: "BRAND",
        entityId: id,
        details: { before },
      });
    });
  }
}
