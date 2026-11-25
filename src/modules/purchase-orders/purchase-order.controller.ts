import { Request, Response, NextFunction } from "express";
import { PurchaseOrderService } from "./purchase-order.service";
import { listPurchaseOrdersQuerySchema, poCodeParamSchema, purchaseOrderBodySchema } from "./purchase-order.schema";
import { sendXlsx, toXlsxBuffer } from "../../utils/xlsx";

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

  async export(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listPurchaseOrdersQuerySchema.parse(req.query);
      const result = await poService.getPurchaseOrders(query);
      const rows = result.items.map((item) => ({
        "Mã phiếu": item.poCode,
        "Trạng thái": item.status,
        "Nhà cung cấp": item.supplierName,
        "Mã NCC": item.supplierCode,
        "Số hóa đơn NCC": item.supplierInvoiceNo ?? "",
        "Số dòng sản phẩm": item.itemCount,
        "Tổng tiền": item.totalAmount,
        "Người tạo": item.createdBy,
        "Ngày tạo": item.createdAt,
        "Ngày ghi nhận": item.confirmedAt,
      }));
      return sendXlsx(res as never, toXlsxBuffer("PhieuNhapHang", rows), "phieu-nhap-hang.xlsx");
    } catch (error) {
      next(error);
    }
  }
}
