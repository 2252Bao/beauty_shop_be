import type { Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { writeAudit, type AuditContext } from "../../utils/audit";
import type { CreateCategoryInput, ListCategoriesQuery, UpdateCategoryInput } from "./category.schema";

const usageCount = { _count: { select: { products: true, promotionCategories: true } } } as const;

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

    const [items, totalItems] = await Promise.all([
      prisma.category.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { categoryCode: "asc" },
        include: usageCount,
      }),
      prisma.category.count({ where }),
    ]);

    return { items, page, pageSize, totalItems };
  }

  async getCategoryById(id: number) {
    const row = await prisma.category.findUnique({ where: { id }, include: usageCount });
    if (!row) throw new AppError(404, "CAT_NOT_FOUND", "Không tìm thấy danh mục");
    return row;
  }

  private async assertCodeFree(categoryCode: string, exceptId?: number) {
    const dup = await prisma.category.findUnique({ where: { categoryCode } });
    if (dup && dup.id !== exceptId) {
      throw new AppError(409, "CAT_CODE_DUPLICATED", "Mã danh mục đã tồn tại", "categoryCode");
    }
  }

  async createCategory(data: CreateCategoryInput, ctx: AuditContext) {
    await this.assertCodeFree(data.categoryCode);
    return prisma.$transaction(async (tx) => {
      const row = await tx.category.create({ data: data as any });
      await writeAudit(tx, ctx, {
        action: "CREATE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: row.id,
        details: { after: row },
      });
      return row;
    });
  }

  async updateCategory(id: number, data: UpdateCategoryInput, ctx: AuditContext) {
    const before = await this.getCategoryById(id);
    if (data.categoryCode) await this.assertCodeFree(data.categoryCode, id);
    return prisma.$transaction(async (tx) => {
      const row = await tx.category.update({ where: { id }, data });
      await writeAudit(tx, ctx, {
        action: "UPDATE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: id,
        details: { before, after: row },
      });
      return row;
    });
  }

  /** Ngừng sử dụng (UC02 - 1b): không còn chọn được cho sản phẩm mới, liên kết cũ vẫn giữ. */
  async deactivateCategory(id: number, ctx: AuditContext) {
    const before = await this.getCategoryById(id);
    if (before.status === "INACTIVE") return before;
    return prisma.$transaction(async (tx) => {
      const row = await tx.category.update({ where: { id }, data: { status: "INACTIVE" } });
      await writeAudit(tx, ctx, {
        action: "DEACTIVATE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: id,
      });
      return row;
    });
  }

  /** Chỉ xóa được khi chưa được tham chiếu (UC02 - 1c). */
  async deleteCategory(id: number, ctx: AuditContext) {
    const before = await this.getCategoryById(id);
    if (before._count.products > 0 || before._count.promotionCategories > 0) {
      throw new AppError(
        409,
        "CAT_IN_USE",
        "Danh mục đã được sử dụng, hãy ngừng sử dụng hoặc chuyển sản phẩm sang danh mục khác",
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id } });
      await writeAudit(tx, ctx, {
        action: "DELETE_CATEGORY",
        module: "PRODUCT",
        entityType: "CATEGORY",
        entityId: id,
        details: { before },
      });
    });
  }
}
