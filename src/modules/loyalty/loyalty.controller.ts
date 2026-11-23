import { Request, Response, NextFunction } from "express";
import { LoyaltyService } from "./loyalty.service";
import { updateLoyaltyConfigSchema } from "./loyalty.schema";

const loyaltyService = new LoyaltyService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class LoyaltyController {
  async getConfig(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await loyaltyService.getConfig();
      return res.status(200).json({ success: true, message: "Lấy cấu hình thành công", data });
    } catch (error) {
      next(error);
    }
  }

  async updateConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updateLoyaltyConfigSchema.parse(req.body);
      const data = await loyaltyService.updateConfig(input, ctxOf(req));
      return res.status(200).json({ success: true, message: "Lưu cấu hình thành công", data });
    } catch (error) {
      next(error);
    }
  }
}
