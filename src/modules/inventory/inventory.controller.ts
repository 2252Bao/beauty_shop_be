import { Request, Response, NextFunction } from "express";
import { InventoryService } from "./inventory.service";
import {
  batchesQuerySchema,
  batchIdParamSchema,
  expiryQuerySchema,
  listStockQuerySchema,
  movementsQuerySchema,
  productIdParamSchema,
} from "./inventory.schema";

const inventoryService = new InventoryService();

export class InventoryController {
  async getStock(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listStockQuerySchema.parse(req.query);
      const result = await inventoryService.listStock(query);
      return res.status(200).json({ success: true, message: "Tra cứu tồn kho thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getProductBatches(req: Request, res: Response, next: NextFunction) {
    try {
      const { productId } = productIdParamSchema.parse(req.params);
      const query = batchesQuerySchema.parse(req.query);
      const result = await inventoryService.getProductBatches(productId, query);
      return res.status(200).json({ success: true, message: "Lấy danh sách lô thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getBatchMovements(req: Request, res: Response, next: NextFunction) {
    try {
      const { batchId } = batchIdParamSchema.parse(req.params);
      const query = movementsQuerySchema.parse(req.query);
      const result = await inventoryService.getBatchMovements(batchId, query);
      return res.status(200).json({ success: true, message: "Lấy lịch sử biến động kho thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getExpiry(req: Request, res: Response, next: NextFunction) {
    try {
      const query = expiryQuerySchema.parse(req.query);
      const result = await inventoryService.getExpiryList(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách theo dõi hạn dùng thành công", data: result });
    } catch (error) {
      next(error);
    }
  }
}
