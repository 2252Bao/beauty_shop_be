import type { NextFunction, Request, Response } from "express";
import { PromotionService } from "./promotion.service";
import { listPromotionsQuerySchema, promotionBodySchema, voucherCodeParamSchema } from "./promotion.schema";

const service = new PromotionService();
const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class PromotionController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await service.list(listPromotionsQuerySchema.parse(req.query));
      return res.status(200).json({ success: true, message: "Lấy danh sách voucher thành công", data });
    } catch (error) { next(error); }
  }

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const { voucherCode } = voucherCodeParamSchema.parse(req.params);
      const data = await service.getDetail(voucherCode);
      return res.status(200).json({ success: true, message: "Lấy chi tiết voucher thành công", data });
    } catch (error) { next(error); }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await service.create(promotionBodySchema.parse(req.body), ctxOf(req));
      return res.status(201).json({ success: true, message: "Tạo voucher thành công", data });
    } catch (error) { next(error); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { voucherCode } = voucherCodeParamSchema.parse(req.params);
      const data = await service.update(voucherCode, promotionBodySchema.parse(req.body), ctxOf(req));
      return res.status(200).json({ success: true, message: "Cập nhật voucher thành công", data });
    } catch (error) { next(error); }
  }

  async pause(req: Request, res: Response, next: NextFunction) {
    try {
      const { voucherCode } = voucherCodeParamSchema.parse(req.params);
      const data = await service.setStatus(voucherCode, "PAUSED", ctxOf(req));
      return res.status(200).json({ success: true, message: "Tạm dừng voucher thành công", data });
    } catch (error) { next(error); }
  }

  async resume(req: Request, res: Response, next: NextFunction) {
    try {
      const { voucherCode } = voucherCodeParamSchema.parse(req.params);
      const data = await service.setStatus(voucherCode, "ACTIVE", ctxOf(req));
      return res.status(200).json({ success: true, message: "Kích hoạt voucher thành công", data });
    } catch (error) { next(error); }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const { voucherCode } = voucherCodeParamSchema.parse(req.params);
      const data = await service.setStatus(voucherCode, "CANCELLED", ctxOf(req));
      return res.status(200).json({ success: true, message: "Hủy voucher thành công", data });
    } catch (error) { next(error); }
  }

  async report(req: Request, res: Response, next: NextFunction) {
    try {
      const { voucherCode } = voucherCodeParamSchema.parse(req.params);
      const data = await service.report(voucherCode);
      return res.status(200).json({ success: true, message: "Lấy báo cáo voucher thành công", data });
    } catch (error) { next(error); }
  }
}
