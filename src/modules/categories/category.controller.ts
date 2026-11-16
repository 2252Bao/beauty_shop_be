import { Request, Response, NextFunction } from "express";
import { CategoryService } from "./category.service";
import {
  categoryCodeParamSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from "./category.schema";

const categoryService = new CategoryService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class CategoryController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listCategoriesQuerySchema.parse(req.query);
      const result = await categoryService.getCategories(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách danh mục thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryCode } = categoryCodeParamSchema.parse(req.params);
      const category = await categoryService.getCategoryByCode(categoryCode);
      return res.status(200).json({ success: true, message: "Lấy thông tin danh mục thành công", data: category });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = createCategorySchema.parse(req.body);
      const category = await categoryService.createCategory(data, ctxOf(req));
      return res.status(201).json({ success: true, message: "Thêm danh mục thành công", data: category });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryCode } = categoryCodeParamSchema.parse(req.params);
      const data = updateCategorySchema.parse(req.body);
      const category = await categoryService.updateCategory(categoryCode, data, ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật danh mục thành công", data: category });
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryCode } = categoryCodeParamSchema.parse(req.params);
      const category = await categoryService.deactivateCategory(categoryCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã ngừng sử dụng danh mục", data: category });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const { categoryCode } = categoryCodeParamSchema.parse(req.params);
      await categoryService.deleteCategory(categoryCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Xóa danh mục thành công" });
    } catch (error) {
      next(error);
    }
  }
}
