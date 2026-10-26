import type { NextFunction, Request, Response } from "express";
import { ZodError, z } from "zod";
import {
  createPromotionSchema,
  listPromotionsQuerySchema,
  updatePromotionSchema,
} from "./promotion.schema";
import { PromotionService } from "./promotion.service";

const promotionService = new PromotionService();
const voucherCodeSchema = z.string().min(1);

function mapPromotionValidationError(error: unknown) {
  if (!(error instanceof ZodError)) return error;
  const issues = error.issues;
  const path = issues[0]?.path ?? [];

  if (path.includes("startDate") || path.includes("endDate")) {
    return Object.assign(
      new Error("Ngày bắt đầu không được lớn hơn ngày kết thúc"),
      { statusCode: 422, errorCode: "PROM_DATE_RANGE_INVALID" },
    );
  }
  if (path.includes("discountValue") || path.includes("discountType")) {
    return Object.assign(
      new Error("Mức giảm không hợp lệ"),
      { statusCode: 422, errorCode: "PROM_DISCOUNT_VALUE_INVALID" },
    );
  }
  if (path.includes("limitPerCustomer")) {
    return Object.assign(
      new Error("Số lượt sử dụng trên mỗi khách hàng không được vượt quá tổng số lượt sử dụng"),
      { statusCode: 422, errorCode: "PROM_LIMIT_PER_CUSTOMER_INVALID" },
    );
  }
  return error;
}

export class PromotionController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listPromotionsQuerySchema.parse(req.query);
      const data = await promotionService.list(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createPromotionSchema.parse(req.body);
      const data = await promotionService.create(input, req.user!.userId);
      return res.status(201).json({ success: true, message: "Tạo chương trình khuyến mãi thành công", data });
    } catch (error) {
      return next(mapPromotionValidationError(error));
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updatePromotionSchema.parse(req.body);
      const voucherCode = voucherCodeSchema.parse(req.params.voucherCode);
      const data = await promotionService.update(voucherCode, input);
      return res.status(200).json({ success: true, message: "Cập nhật chương trình khuyến mãi thành công", data });
    } catch (error) {
      return next(mapPromotionValidationError(error));
    }
  }

  async toggle(req: Request, res: Response, next: NextFunction) {
    try {
      const voucherCode = voucherCodeSchema.parse(req.params.voucherCode);
      const data = await promotionService.toggle(voucherCode);
      const message = data.status === "PAUSED"
        ? "Tạm dừng chương trình thành công"
        : "Kích hoạt chương trình thành công";
      return res.status(200).json({ success: true, message, data });
    } catch (error) {
      return next(error);
    }
  }

  async report(req: Request, res: Response, next: NextFunction) {
    try {
      const voucherCode = voucherCodeSchema.parse(req.params.voucherCode);
      const data = await promotionService.report(voucherCode);
      return res.status(200).json({ success: true, message: "Lấy báo cáo thành công", data });
    } catch (error) {
      return next(error);
    }
  }
}
