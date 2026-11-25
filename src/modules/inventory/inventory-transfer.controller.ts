import type { NextFunction, Request, Response } from "express";
import { createTransferSchema, suggestTransferQuerySchema } from "./inventory.schema";
import { InventoryTransferService } from "./inventory-transfer.service";

const service = new InventoryTransferService();

export class InventoryTransferController {
  async suggest(req: Request, res: Response, next: NextFunction) {
    try {
      const query = suggestTransferQuerySchema.parse(req.query);
      const data = await service.suggest(query.productId, query.quantity, query.direction);
      return res.status(200).json({ success: true, message: "Gợi ý lô điều chuyển theo FEFO thành công", data });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = createTransferSchema.parse(req.body);
      const data = await service.create(body, { userId: req.user!.userId, ip: req.ip });
      return res.status(201).json({ success: true, message: "Điều chuyển tồn kho thành công", data });
    } catch (error) {
      next(error);
    }
  }
}
