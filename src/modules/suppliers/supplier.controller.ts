import { Request, Response, NextFunction } from "express";
import { SupplierService } from "./supplier.service";
import {
  createSupplierSchema,
  idParamSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
} from "./supplier.schema";

const supplierService = new SupplierService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class SupplierController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listSuppliersQuerySchema.parse(req.query);
      const result = await supplierService.getSuppliers(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách nhà cung cấp thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const supplier = await supplierService.getSupplierById(id);
      return res.status(200).json({ success: true, message: "Lấy thông tin nhà cung cấp thành công", data: supplier });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = createSupplierSchema.parse(req.body);
      const supplier = await supplierService.createSupplier(data, ctxOf(req));
      return res.status(201).json({ success: true, message: "Thêm nhà cung cấp thành công", data: supplier });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const data = updateSupplierSchema.parse(req.body);
      const supplier = await supplierService.updateSupplier(id, data, ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật nhà cung cấp thành công", data: supplier });
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const supplier = await supplierService.deactivateSupplier(id, ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã ngừng hợp tác với nhà cung cấp", data: supplier });
    } catch (error) {
      next(error);
    }
  }

  async getProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const result = await supplierService.getSupplierProducts(id);
      return res.status(200).json({ success: true, message: "Lấy danh sách sản phẩm cung ứng thành công", data: result });
    } catch (error) {
      next(error);
    }
  }
}
