import { Request, Response, NextFunction } from "express";
import { BrandService } from "./brand.service";
import {
  brandCodeParamSchema,
  createBrandSchema,
  listBrandsQuerySchema,
  updateBrandSchema,
} from "./brand.schema";

const brandService = new BrandService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class BrandController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listBrandsQuerySchema.parse(req.query);
      const result = await brandService.getBrands(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách thương hiệu thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { brandCode } = brandCodeParamSchema.parse(req.params);
      const brand = await brandService.getBrandByCode(brandCode);
      return res.status(200).json({ success: true, message: "Lấy thông tin thương hiệu thành công", data: brand });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = createBrandSchema.parse(req.body);
      const brand = await brandService.createBrand(data, ctxOf(req));
      return res.status(201).json({ success: true, message: "Thêm thương hiệu thành công", data: brand });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { brandCode } = brandCodeParamSchema.parse(req.params);
      const data = updateBrandSchema.parse(req.body);
      const brand = await brandService.updateBrand(brandCode, data, ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật thương hiệu thành công", data: brand });
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: Request, res: Response, next: NextFunction) {
    try {
      const { brandCode } = brandCodeParamSchema.parse(req.params);
      const brand = await brandService.deactivateBrand(brandCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã ngừng sử dụng thương hiệu", data: brand });
    } catch (error) {
      next(error);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const { brandCode } = brandCodeParamSchema.parse(req.params);
      await brandService.deleteBrand(brandCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Xóa thương hiệu thành công" });
    } catch (error) {
      next(error);
    }
  }
}
