import { Request, Response, NextFunction } from "express";
import { AuditLogService } from "./audit-log.service";
import { listAuditLogsQuerySchema, logIdParamSchema } from "./audit-log.schema";

const auditLogService = new AuditLogService();

export class AuditLogController {
  async getList(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listAuditLogsQuerySchema.parse(req.query);
      const data = await auditLogService.getAuditLogs(query);
      return res.status(200).json({ success: true, message: "Lấy nhật ký thao tác thành công", data });
    } catch (error) {
      next(error);
    }
  }

  async getDetail(req: Request, res: Response, next: NextFunction) {
    try {
      const { logId } = logIdParamSchema.parse(req.params);
      const data = await auditLogService.getAuditLogById(logId);
      return res.status(200).json({ success: true, message: "Lấy chi tiết nhật ký thành công", data });
    } catch (error) {
      next(error);
    }
  }

  async getFilters(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await auditLogService.getFilterOptions();
      return res.status(200).json({ success: true, message: "Lấy bộ lọc thành công", data });
    } catch (error) {
      next(error);
    }
  }
}
