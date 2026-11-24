import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import {
  cashMovementSchema,
  closeShiftSchema,
  openShiftSchema,
  shiftIdParamSchema,
  shiftListQuerySchema,
} from "./shift.schema";
import { ShiftService } from "./shift.service";

const shiftService = new ShiftService();

export class ShiftController {
  async getCurrent(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await shiftService.getCurrentShift(req.user!.userId);
      return res.status(200).json({
        success: true,
        message: "Lấy thông tin ca làm việc hiện tại thành công",
        data,
      });
    } catch (error) {
      return next(error);
    }
  }

  async open(req: Request, res: Response, next: NextFunction) {
    try {
      const { openingCash } = openShiftSchema.parse(req.body);
      const data = await shiftService.openShift(req.user!.userId, openingCash);
      return res.status(201).json({ success: true, message: "Mở ca làm việc thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Số tiền mở ca không hợp lệ"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      return next(error);
    }
  }

  async addCashMovement(req: Request, res: Response, next: NextFunction) {
    try {
      const { shiftId } = shiftIdParamSchema.parse(req.params);
      const input = cashMovementSchema.parse(req.body);
      const data = await shiftService.addCashMovement(shiftId, req.user!.userId, input);
      return res.status(201).json({ success: true, message: "Ghi nhận thu chi thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Dữ liệu thu chi không hợp lệ"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      return next(error);
    }
  }

  async summary(req: Request, res: Response, next: NextFunction) {
    try {
      const { shiftId } = shiftIdParamSchema.parse(req.params);
      const canManage = req.user!.roles.some((role) => ["ADMIN", "STORE_MANAGER"].includes(role));
      const data = await shiftService.getSummary(shiftId, req.user!.userId, canManage);
      return res.status(200).json({ success: true, message: "Lấy tổng kết ca thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async close(req: Request, res: Response, next: NextFunction) {
    try {
      const { shiftId } = shiftIdParamSchema.parse(req.params);
      const input = closeShiftSchema.parse(req.body);
      const data = await shiftService.closeShift(shiftId, req.user!.userId, input);
      return res.status(200).json({ success: true, message: "Chốt ca thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Chưa nhập số tiền thực tế hoặc nhập số âm"), {
          statusCode: 422,
          errorCode: "COMMON_VALIDATION_FAILED",
        }));
      }
      return next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = shiftListQuerySchema.parse(req.query);
      const data = await shiftService.list(query);
      return res.status(200).json({ success: true, message: "Lấy lịch sử ca thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { shiftId } = shiftIdParamSchema.parse(req.params);
      const data = await shiftService.getById(shiftId);
      return res.status(200).json({ success: true, message: "Lấy chi tiết ca thành công", data });
    } catch (error) {
      return next(error);
    }
  }
}
