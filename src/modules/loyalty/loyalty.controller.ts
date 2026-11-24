import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { loyaltyConfigSchema } from "./loyalty.schema";
import { LoyaltyService } from "./loyalty.service";

const loyaltyService = new LoyaltyService();

export class LoyaltyController {
  async updateConfig(req: Request, res: Response, next: NextFunction) {
    try {
      let input;
      try {
        input = loyaltyConfigSchema.parse(req.body);
      } catch (error) {
        if (!(error instanceof ZodError)) throw error;
        const pointRateInvalid = error.issues.some((issue) => issue.path[0] === "amountPerPoint");
        throw Object.assign(
          new Error(pointRateInvalid
            ? "Tỷ lệ quy đổi điểm không hợp lệ"
            : "Mức chi tiêu của hạng sau phải lớn hơn hạng trước"),
          {
            statusCode: 422,
            errorCode: pointRateInvalid ? "CUS_POINT_RATE_INVALID" : "CUS_TIER_SPEND_INVALID",
          },
        );
      }
      const data = await loyaltyService.updateConfig(input, req.user!.userId);
      return res.status(200).json({ success: true, message: "Lưu cấu hình thành công", data });
    } catch (error) {
      return next(error);
    }
  }
}
