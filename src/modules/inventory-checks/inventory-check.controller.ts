import { Request, Response, NextFunction } from "express";
import { InventoryCheckService } from "./inventory-check.service";
import {
  checkCodeParamSchema,
  createInventoryCheckSchema,
  listInventoryChecksQuerySchema,
  submitInventoryCheckSchema,
} from "./inventory-check.schema";
import { sendXlsx, toXlsxBuffer } from "../../utils/xlsx";

const service = new InventoryCheckService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class InventoryCheckController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listInventoryChecksQuerySchema.parse(req.query);
      const data = await service.list(query);
      return res.status(200).json({ success: true, message: "Lay danh sach phieu kiem ke thanh cong", data });
    } catch (error) {
      next(error);
    }
  }

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const { checkCode } = checkCodeParamSchema.parse(req.params);
      const data = await service.getDetail(checkCode);
      return res.status(200).json({ success: true, message: "Lay chi tiet phieu kiem ke thanh cong", data });
    } catch (error) {
      next(error);
    }
  }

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

  async complete(req: Request, res: Response, next: NextFunction) {
    try {
      const { checkCode } = checkCodeParamSchema.parse(req.params);
      const result = await service.approveInventoryCheck(checkCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Hoàn tất kiểm kê không cần duyệt thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async export(req: Request, res: Response, next: NextFunction) {
    try {
      const { checkCode } = checkCodeParamSchema.parse(req.params);
      const check = await service.getCheckForExport(checkCode);
      const rows = check.details.map((detail) => ({
        "Mã phiếu": check.checkCode,
        "Loại kiểm kê": check.checkType,
        "Batch ID": detail.batchId ?? "",
        "Product ID": detail.productId ?? "",
        "Tồn snapshot": detail.snapshotQty,
        "Số lượng kiểm": detail.countedQty ?? "",
        "Chênh lệch": detail.differenceQty ?? "",
        "Ghi chú": detail.note ?? "",
      }));
      return sendXlsx(res as never, toXlsxBuffer("KiemKe", rows), `kiem-ke-${check.checkCode}.xlsx`);
    } catch (error) {
      next(error);
    }
  }
}
