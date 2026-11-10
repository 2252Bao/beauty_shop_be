import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateCategoryInput, ListCategoriesQuery, UpdateCategoryInput } from "./category.schema";

const withUsage = { _count: { select: { products: true, promotionCategories: true } } } as const;

type CategoryRow = { categoryCode: string; categoryName: string; description: string | null; status: string };

/** Dữ liệu trả ra theo contract: định danh bằng categoryCode, không lộ id nội bộ. */
const toDto = (c: CategoryRow, productCount?: number) => ({
  categoryCode: c.categoryCode,
  categoryName: c.categoryName,
  description: c.description,
  status: c.status,
  ...(productCount === undefined ? {} : { productCount }),
});

export class CategoryService {
  async getCategories(query: ListCategoriesQuery) {
    const { page, pageSize } = query;
    const where: Prisma.CategoryWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { categoryCode: { contains: query.keyword, mode: "insensitive" } },
              { categoryName: { contains: query.keyword, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      prisma.category.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { categoryCode: "asc" },
        include: withUsage,
      }),
      prisma.category.count({ where }),
    ]);

    return { items: rows.map((r) => toDto(r, r._count.products)), page, pageSize, totalItems };
  }

  private async findOrThrow(categoryCode: string) {
    const row = await prisma.category.findUnique({ where: { categoryCode }, include: withUsage });
    if (!row) throw new AppError(404, "PROD_CATEGORY_NOT_FOUND", "Không tìm thấy danh mục");
    return row;
  }

  async getCategoryByCode(categoryCode: string) {
    const row = await this.findOrThrow(categoryCode);
    return toDto(row, row._count.products);
  }

  async createCategory(data: CreateCategoryInput, ctx: AuditContext) {
    const dup = await prisma.category.findUnique({ where: { categoryCode: data.categoryCode } });
    if (dup) throw new AppError(409, "PROD_CATEGORY_DUPLICATED", "Mã danh mục đã tồn tại", "categoryCode");

    return prisma.$transaction(async (tx) => {
      const row = await tx.category.create({ data });
      await writeAudit(tx, ctx, {
        action: "CREATE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: row.id,
        details: { after: row },
      });
      return toDto(row, 0);
    });
  }

  async updateCategory(categoryCode: string, data: UpdateCategoryInput, ctx: AuditContext) {
    const before = await this.findOrThrow(categoryCode);
    return prisma.$transaction(async (tx) => {
      const row = await tx.category.update({ where: { id: before.id }, data });
      await writeAudit(tx, ctx, {
        action: "UPDATE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: before.id,
        details: { before, after: row },
      });
      return toDto(row, before._count.products);
    });
  }

  /** Ngừng sử dụng (UC02 - 1b): không chọn được cho sản phẩm mới, liên kết cũ vẫn giữ. */
  async deactivateCategory(categoryCode: string, ctx: AuditContext) {
    const before = await this.findOrThrow(categoryCode);
    if (before.status === "INACTIVE") return toDto(before, before._count.products);
    return prisma.$transaction(async (tx) => {
      const row = await tx.category.update({ where: { id: before.id }, data: { status: "INACTIVE" } });
      await writeAudit(tx, ctx, {
        action: "DEACTIVATE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: before.id,
      });
      return toDto(row, before._count.products);
    });
  }

  /** Chỉ xóa được khi chưa được tham chiếu (UC02 - 1c). */
  async deleteCategory(categoryCode: string, ctx: AuditContext) {
    const before = await this.findOrThrow(categoryCode);
    if (before._count.products > 0 || before._count.promotionCategories > 0) {
      throw new AppError(
        409,
        "PROD_CATEGORY_IN_USE",
        "Danh mục đã được sử dụng, hãy ngừng sử dụng hoặc chuyển sản phẩm sang danh mục khác",
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id: before.id } });
      await writeAudit(tx, ctx, {
        action: "DELETE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: before.id,
        details: { before },
      });
    });
  }
}
