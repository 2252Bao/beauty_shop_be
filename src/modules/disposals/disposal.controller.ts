import { Request, Response, NextFunction } from "express";
import { DisposalService } from "./disposal.service";
import {
  createDisposalSchema,
  disposalCodeParamSchema,
  listDisposalsQuerySchema,
} from "./disposal.schema";
import { sendXlsx, toXlsxBuffer } from "../../utils/xlsx";

const service = new DisposalService();

const ctxOf = (req: Request) => ({ userId: req.user!.userId, ip: req.ip });

export class DisposalController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listDisposalsQuerySchema.parse(req.query);
      const data = await service.list(query);
      return res.status(200).json({ success: true, message: "Lay danh sach phieu xuat huy thanh cong", data });
    } catch (error) {
      next(error);
    }
  }

  async detail(req: Request, res: Response, next: NextFunction) {
    try {
      const { disposalCode } = disposalCodeParamSchema.parse(req.params);
      const data = await service.getDetail(disposalCode);
      return res.status(200).json({ success: true, message: "Lay chi tiet phieu xuat huy thanh cong", data });
    } catch (error) {
      next(error);
    }
  }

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

  async export(req: Request, res: Response, next: NextFunction) {
    try {
      const { disposalCode } = disposalCodeParamSchema.parse(req.params);
      const data = await service.getDisposalForExport(disposalCode);
      const rows = data.details.map((detail) => ({
        "Mã phiếu": data.disposalCode,
        "Batch ID": detail.batchId,
        "Mã lô": detail.batch.lotCode,
        "SKU": detail.batch.product.sku,
        "Sản phẩm": detail.batch.product.productName,
        "Số lượng": detail.quantity,
        "Giá vốn": detail.unitCost?.toNumber() ?? detail.batch.costPrice.toNumber(),
        "Lý do dòng": detail.itemReason ?? "",
      }));
      return sendXlsx(res as never, toXlsxBuffer("PhieuXuatHuy", rows), `phieu-xuat-huy-${disposalCode}.xlsx`);
    } catch (error) {
      next(error);
    }
  }
}
