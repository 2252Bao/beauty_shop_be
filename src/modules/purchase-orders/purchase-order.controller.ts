import { Request, Response, NextFunction } from "express";
import { PurchaseOrderService } from "./purchase-order.service";
import { idParamSchema, listPurchaseOrdersQuerySchema, purchaseOrderBodySchema } from "./purchase-order.schema";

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
      const { id } = idParamSchema.parse(req.params);
      const po = await poService.getPurchaseOrderById(id);
      return res.status(200).json({ success: true, message: "Lấy thông tin phiếu nhập thành công", data: po });
    } catch (error) {
      next(error);
    }
  }

  async createDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const body = purchaseOrderBodySchema.parse(req.body);
      const po = await poService.createDraft(body, ctxOf(req));
      return res.status(201).json({ success: true, message: "Lưu phiếu nhập nháp thành công", data: po });
    } catch (error) {
      next(error);
    }
  }

  async updateDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const body = purchaseOrderBodySchema.parse(req.body);
      const po = await poService.updateDraft(id, body, ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật phiếu nhập nháp thành công", data: po });
    } catch (error) {
      next(error);
    }
  }

  async confirm(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const { po, alreadyConfirmed } = await poService.confirmPurchaseOrder(id, ctxOf(req));
      return res.status(200).json({
        success: true,
        message: alreadyConfirmed ? "Phiếu nhập đã được ghi nhận trước đó, tồn kho không thay đổi" : "Nhập kho thành công",
        data: po,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = idParamSchema.parse(req.params);
      const po = await poService.cancelDraft(id, ctxOf(req));
      return res.status(200).json({ success: true, message: "Đã hủy phiếu nhập nháp", data: po });
    } catch (error) {
      next(error);
    }
  }
}
