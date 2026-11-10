import { Request, Response, NextFunction } from "express";
import { SupplierService } from "./supplier.service";
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  supplierCodeParamSchema,
  supplierOrdersQuerySchema,
  supplierProductsQuerySchema,
  updateSupplierSchema,
} from "./supplier.schema";

const supplierService = new SupplierService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class SupplierController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listSuppliersQuerySchema.parse(req.query);
      const result = await supplierService.getSuppliers(query);
      const message = query.keyword ? "Tìm kiếm thành công" : "Lấy danh sách thành công";
      return res.status(200).json({ success: true, message, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { supplierCode } = supplierCodeParamSchema.parse(req.params);
      const supplier = await supplierService.getSupplierByCode(supplierCode);
      return res.status(200).json({ success: true, message: "Lấy thông tin thành công", data: supplier });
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
      const { supplierCode } = supplierCodeParamSchema.parse(req.params);
      const data = updateSupplierSchema.parse(req.body);
      const supplier = await supplierService.updateSupplier(supplierCode, data, ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật nhà cung cấp thành công", data: supplier });
    } catch (error) {
      next(error);
    }
  }

  async deactivate(req: Request, res: Response, next: NextFunction) {
    try {
      const { supplierCode } = supplierCodeParamSchema.parse(req.params);
      const result = await supplierService.deactivateSupplier(supplierCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Ngừng hợp tác thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async restore(req: Request, res: Response, next: NextFunction) {
    try {
      const { supplierCode } = supplierCodeParamSchema.parse(req.params);
      const result = await supplierService.restoreSupplier(supplierCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Khôi phục nhà cung cấp thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getPurchaseOrders(req: Request, res: Response, next: NextFunction) {
    try {
      const { supplierCode } = supplierCodeParamSchema.parse(req.params);
      const query = supplierOrdersQuerySchema.parse(req.query);
      const result = await supplierService.getSupplierPurchaseOrders(supplierCode, query);
      return res.status(200).json({ success: true, message: "Lấy lịch sử nhập hàng thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const { supplierCode } = supplierCodeParamSchema.parse(req.params);
      const query = supplierProductsQuerySchema.parse(req.query);
      const result = await supplierService.getSupplierProducts(supplierCode, query);
      return res.status(200).json({ success: true, message: "Lấy danh sách sản phẩm thành công", data: result });
    } catch (error) {
      next(error);
    }
  }
}
