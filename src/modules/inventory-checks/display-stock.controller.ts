import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { displayStockParamSchema, updateDisplayStockSchema } from "./inventory-check.schema";
import { DisplayStockService } from "./display-stock.service";

const service = new DisplayStockService();

export class DisplayStockController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await service.list();
      return res.status(200).json({ success: true, message: "Lấy tồn trưng bày thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { batchId } = displayStockParamSchema.parse(req.params);
      const { quantity } = updateDisplayStockSchema.parse(req.body);
      const data = await service.update(batchId, quantity);
      return res.status(200).json({ success: true, message: "Cập nhật tồn trưng bày thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Số lượng trưng bày không hợp lệ"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      return next(error);
    }
  }
}
