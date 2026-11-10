import { Request, Response, NextFunction } from "express";
import { PurchaseOrderService } from "./purchase-order.service";
import { listPurchaseOrdersQuerySchema, poCodeParamSchema, purchaseOrderBodySchema } from "./purchase-order.schema";

const poService = new PurchaseOrderService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class PurchaseOrderController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listPurchaseOrdersQuerySchema.parse(req.query);
      const result = await poService.getPurchaseOrders(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách phiếu nhập thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { poCode } = poCodeParamSchema.parse(req.params);
      const po = await poService.getPurchaseOrderByCode(poCode);
      return res.status(200).json({ success: true, message: "Lấy thông tin phiếu nhập thành công", data: po });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = purchaseOrderBodySchema.parse(req.body);
      const po = await poService.createPurchaseOrder(body, ctxOf(req));
      const message = body.saveAsDraft ? "Lưu phiếu nhập nháp thành công" : "Nhập kho thành công";
      return res.status(201).json({ success: true, message, data: po });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { poCode } = poCodeParamSchema.parse(req.params);
      const body = purchaseOrderBodySchema.parse(req.body);
      const po = await poService.updatePurchaseOrder(poCode, body, ctxOf(req));
      const message = body.saveAsDraft ? "Cập nhật phiếu nhập nháp thành công" : "Nhập kho thành công";
      return res.status(200).json({ success: true, message, data: po });
    } catch (error) {
      next(error);
    }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const { poCode } = poCodeParamSchema.parse(req.params);
      const po = await poService.cancelPurchaseOrder(poCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã hủy phiếu nhập nháp", data: po });
    } catch (error) {
      next(error);
    }
  }
}
