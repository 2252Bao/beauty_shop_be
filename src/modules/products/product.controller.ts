import { Request, Response, NextFunction } from "express";
import { ProductService } from "./product.service";
import { createProductSchema, listProductsQuerySchema, skuParamSchema, updateProductSchema } from "./product.schema";

const productService = new ProductService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class ProductController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listProductsQuerySchema.parse(req.query);
      const result = await productService.getProducts(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách sản phẩm thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { sku } = skuParamSchema.parse(req.params);
      const product = await productService.getProductBySku(sku);
      return res.status(200).json({ success: true, message: "Lấy thông tin sản phẩm thành công", data: product });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = createProductSchema.parse(req.body);
      const product = await productService.createProduct(data, ctxOf(req));
      return res.status(201).json({ success: true, message: "Thêm sản phẩm thành công", data: product });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { sku } = skuParamSchema.parse(req.params);
      const data = updateProductSchema.parse(req.body);
      const product = await productService.updateProduct(sku, data, ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật sản phẩm thành công", data: product });
    } catch (error) {
      next(error);
    }
  }

  async discontinue(req: Request, res: Response, next: NextFunction) {
    try {
      const { sku } = skuParamSchema.parse(req.params);
      const product = await productService.setStatus(sku, "DISCONTINUED", ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã ngừng kinh doanh sản phẩm", data: product });
    } catch (error) {
      next(error);
    }
  }

  async reactivate(req: Request, res: Response, next: NextFunction) {
    try {
      const { sku } = skuParamSchema.parse(req.params);
      const product = await productService.setStatus(sku, "ACTIVE", ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã kinh doanh lại sản phẩm", data: product });
    } catch (error) {
      next(error);
    }
  }
}
