import { Request, Response, NextFunction } from "express";
import { DisposalService } from "./disposal.service";
import { createDisposalSchema, disposalCodeParamSchema } from "./disposal.schema";

const service = new DisposalService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class DisposalController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = createDisposalSchema.parse(req.body);
      const result = await service.createDisposal(body, ctxOf(req));
      return res.status(201).json({ success: true, message: "Tạo đề xuất xuất hủy thành công", data: result });
    } catch (error) {
      next(error);
    }
  }

  async approve(req: Request, res: Response, next: NextFunction) {
    try {
      const { disposalCode } = disposalCodeParamSchema.parse(req.params);
      const result = await service.approveDisposal(disposalCode, ctxOf(req));
      return res.status(200).json({ success: true, message: "Duyệt xuất hủy thành công", data: result });
    } catch (error) {
      next(error);
    }
  }
}
