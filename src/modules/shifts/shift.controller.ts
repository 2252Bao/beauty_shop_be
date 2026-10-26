import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { openShiftSchema } from "./shift.schema";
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
}
