import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import {
  applyVoucherSchema,
  calculateOrderSchema,
  createOrderSchema,
  listDraftsQuerySchema,
  orderCodeParamSchema,
  paymentSchema,
} from "./order.schema";
import { OrderService } from "./order.service";
import { ReturnService } from "../returns/return.service";
import { createExchangeSchema } from "../returns/return.schema";

const orderService = new OrderService();
const returnService = new ReturnService();

export class OrderController {
  async calculate(req: Request, res: Response, next: NextFunction) {
    try {
      const input = calculateOrderSchema.parse(req.body);
      const data = await orderService.calculate(input);
      return res.status(200).json({
        success: true,
        message: "Tính toán giỏ hàng thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createOrderSchema.parse(req.body);
      const data = await orderService.create(input, req.user!.userId);
      return res.status(201).json({
        success: true,
        message: "Tạo đơn hàng thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async listDrafts(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listDraftsQuerySchema.parse(req.query);
      const data = await orderService.listDrafts(query, req.user!.userId);
      return res.status(200).json({
        success: true,
        message: "Lấy danh sách đơn nháp thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async applyVoucher(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderCode } = orderCodeParamSchema.parse(req.params);
      const { voucherCode } = applyVoucherSchema.parse(req.body);
      const data = await orderService.applyVoucher(orderCode, voucherCode, req.user!.userId);
      return res.status(200).json({
        success: true,
        message: "Áp dụng mã khuyến mãi thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async removeVoucher(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderCode } = orderCodeParamSchema.parse(req.params);
      const data = await orderService.removeVoucher(orderCode, req.user!.userId);
      return res.status(200).json({
        success: true,
        message: "Gỡ mã khuyến mãi khỏi đơn hàng thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderCode } = orderCodeParamSchema.parse(req.params);
      const data = await orderService.cancelOrder(orderCode, req.user!.userId);
      return res.status(200).json({
        success: true,
        message: "Hủy đơn hàng thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async pay(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderCode } = orderCodeParamSchema.parse(req.params);
      const input = paymentSchema.parse(req.body);
      const data = await orderService.pay(orderCode, input, req.user!.userId);
      return res.status(200).json({
        success: true,
        message: "Thanh toán thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async returnableItems(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderCode } = orderCodeParamSchema.parse(req.params);
      const data = await returnService.getReturnableItems(orderCode);
      return res.status(200).json({
        success: true,
        message: "Lấy danh sách thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async exchange(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createExchangeSchema.parse(req.body);
      const data = await returnService.createExchange(input, req.user!.userId);
      return res.status(201).json({ success: true, message: "Lập đơn đổi hàng thành công", data });
    } catch (error) {
      if (
        error instanceof ZodError
        && error.issues.some((issue) => issue.path.includes("itemCondition"))
      ) {
        return next(Object.assign(new Error("Chỉ hàng nguyên seal/nguyên vẹn (INTACT) mới được hỗ trợ đổi hàng"), {
          statusCode: 422,
          errorCode: "POS_ITEM_CONDITION_INVALID",
        }));
      }
      return next(error);
    }
  }
}
