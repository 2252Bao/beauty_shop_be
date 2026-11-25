import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import {
  approvalSchema,
  createReturnSchema,
  refundListQuerySchema,
  refundSchema,
  returnCodeParamSchema,
  updateReturnPolicySchema,
} from "./return.schema";
import { ReturnService } from "./return.service";
import { sendXlsx, toXlsxBuffer } from "../../utils/xlsx";

const returnService = new ReturnService();

export class ReturnController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createReturnSchema.parse(req.body);
      const data = await returnService.createReturn(input, req.user!.userId, req.user!.roles);
      return res.status(201).json({ success: true, message: "Tiếp nhận hàng trả thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = refundListQuerySchema.parse(req.query);
      const data = await returnService.list(query);
      return res.status(200).json({ success: true, message: "Lấy danh sách phiếu đổi trả thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async export(req: Request, res: Response, next: NextFunction) {
    try {
      const base = refundListQuerySchema.parse({ ...req.query, page: 1, pageSize: 100 });
      const items: Array<Awaited<ReturnType<typeof returnService.list>>["items"][number]> = [];
      let page = 1;
      while (true) {
        const result = await returnService.list({ ...base, page, pageSize: 100 });
        items.push(...result.items);
        if (items.length >= result.totalItems || result.items.length === 0) break;
        page += 1;
      }
      const rows = items.map((item) => ({
        "Mã phiếu đổi trả": item.returnCode,
        "Mã đơn gốc": item.originalOrderCode,
        "Tên khách hàng": item.customer?.fullName ?? "",
        "Số điện thoại": item.customer?.phoneNumber ?? "",
        "Lý do": item.returnReason,
        "Tổng hoàn": item.totalRefundAmount,
        "Tín dụng đổi hàng": item.exchangeCreditAmount,
        "Số tiền còn hoàn": item.refundBalance,
        "Trạng thái": item.status,
        "Ngày tạo": item.createdAt,
      }));
      return sendXlsx(res as never, toXlsxBuffer("DoiTra", rows), "lich-su-doi-tra.xlsx");
    } catch (error) {
      next(error);
    }
  }

  async getByCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { returnCode } = returnCodeParamSchema.parse(req.params);
      const data = await returnService.getByCode(returnCode);
      return res.status(200).json({ success: true, message: "Lấy chi tiết phiếu đổi trả thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async decide(req: Request, res: Response, next: NextFunction) {
    try {
      const { returnCode } = returnCodeParamSchema.parse(req.params);
      const input = approvalSchema.parse(req.body);
      const data = await returnService.decide(
        returnCode,
        input.decision,
        input.note,
        req.user!.userId,
      );
      return res.status(200).json({ success: true, message: "Cập nhật duyệt phiếu đổi trả thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async requestRefundOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const { returnCode } = returnCodeParamSchema.parse(req.params);
      const data = await returnService.requestRefundOtp(returnCode, req.user!.userId);
      return res.status(200).json({ success: true, message: "Đã tạo yêu cầu OTP", data });
    } catch (error) {
      return next(error);
    }
  }

  async refund(req: Request, res: Response, next: NextFunction) {
    try {
      const { returnCode } = returnCodeParamSchema.parse(req.params);
      const input = refundSchema.parse(req.body);
      const data = await returnService.refund(returnCode, input, req.user!.userId);
      return res.status(200).json({ success: true, message: "Hoàn tiền thành công", data });
    } catch (error) {
      if (
        error instanceof ZodError
        && error.issues.some((issue) => issue.path.includes("managerOtp"))
      ) {
        return next(Object.assign(new Error("Mã OTP không đúng hoặc đã hết hạn"), {
          statusCode: 422,
          errorCode: "POS_OTP_INVALID",
        }));
      }
      return next(error);
    }
  }

  async getPolicy(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await returnService.getPolicy();
      return res.status(200).json({ success: true, message: "Lấy chính sách đổi trả thành công", data });
    } catch (error) {
      return next(error);
    }
  }

  async updatePolicy(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updateReturnPolicySchema.parse(req.body);
      const data = await returnService.updatePolicy(input);
      return res.status(200).json({ success: true, message: "Cập nhật chính sách đổi trả thành công", data });
    } catch (error) {
      if (error instanceof ZodError) {
        return next(Object.assign(new Error("Chính sách đổi trả không hợp lệ"), {
          statusCode: 422,
          errorCode: "POS_POLICY_INVALID",
        }));
      }
      return next(error);
    }
  }
}
