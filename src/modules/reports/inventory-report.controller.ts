import { Request, Response, NextFunction } from "express";
import { InventoryReportService } from "./inventory-report.service";
import { inventoryReportQuerySchema } from "./inventory-report.schema";

const inventoryReportService = new InventoryReportService();

export class InventoryReportController {
  async getInventoryReport(req: Request, res: Response, next: NextFunction) {
    try {
      const query = inventoryReportQuerySchema.parse(req.query);
      const data = await inventoryReportService.getInventoryReport(query);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data });
    } catch (error) {
      next(error);
    }
  }
}
