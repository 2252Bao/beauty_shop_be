import { Request, Response, NextFunction } from "express";
import { InventoryCheckService } from "./inventory-check.service";
import { checkCodeParamSchema, createInventoryCheckSchema, submitInventoryCheckSchema } from "./inventory-check.schema";

const service = new InventoryCheckService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class InventoryCheckController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = createInventoryCheckSchema.parse(req.body);
      const result = await service.createInventoryCheck(body, ctxOf(req));
      return res.status(201).json({ success: true, message: "Tạo phiếu kiểm kho thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async submitCount(req: Request, res: Response, next: NextFunction) {
    try {
      const { checkCode } = checkCodeParamSchema.parse(req.params);
      const body = submitInventoryCheckSchema.parse(req.body);
      const result = await service.submitCount(checkCode, body.items, ctxOf(req));
      return res.status(200).json({ success: true, message: "Lưu kết quả kiểm kê thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async approve(req: Request, res: Response, next: NextFunction) {
    try {
      const { checkCode } = checkCodeParamSchema.parse(req.params);
      const result = await service.approveInventoryCheck(checkCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Duyệt điều chỉnh thành công", data: result });
    } catch (error) {
      next(error);
    }
  }
}
